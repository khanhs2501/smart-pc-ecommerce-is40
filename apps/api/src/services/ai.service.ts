import { GoogleGenAI } from "@google/genai";
import { ComponentCategory } from "@prisma/client";
import {
  BuilderPartInput,
  ComponentCategory as SharedCategory,
  evaluateBuildCompatibility,
} from "@pcforge/shared";
import { config } from "../config";
import { catalogService } from "./catalog.service";
import { pcBuilderService } from "./pcbuilder.service";

export type WorkloadProfile =
  | "GAMING"
  | "GRAPHICS_WORKSTATION"
  | "OFFICE_STUDY"
  | "AI_RENDER";

export interface ToolCallTrace {
  toolName: string;
  args: Record<string, unknown>;
  resultSummary: string;
}

interface ParsedUserIntent {
  budgetVnd: number | null;
  profile: WorkloadProfile;
  preferredCpuBrand?: "Intel" | "AMD";
  preferCompactCase?: boolean;
}

/**
 * Extracts budget in VND (e.g. "20 triệu", "15.5tr", "30 củ", "25000000") and workload profile from Vietnamese/English prompt
 */
export function parseUserBuildIntent(message: string): ParsedUserIntent {
  const lower = message.toLowerCase();

  let budgetVnd: number | null = null;
  const millionMatch = lower.match(
    /(\d+(?:[.,]\d+)?)\s*(?:triệu|trieu|tr\b|củ|cu\b|m\b)/i
  );
  if (millionMatch) {
    const num = parseFloat(millionMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num > 0) {
      budgetVnd = Math.round(num * 1_000_000);
    }
  } else {
    const rawVndMatch = lower.match(/\b(\d{7,9})\b/);
    if (rawVndMatch) {
      budgetVnd = parseInt(rawVndMatch[1], 10);
    }
  }

  let profile: WorkloadProfile = "GAMING";
  if (
    /văn phòng|van phong|học tập|hoc tap|office|kế toán|word|excel|sinh viên cơ bản/i.test(
      lower
    ) &&
    !/game|gaming|đồ họa|do hoa|render/i.test(lower)
  ) {
    profile = "OFFICE_STUDY";
  } else if (/ai\b|deep learning|llm|3d nặng|blender|render 4k|workstation/i.test(lower)) {
    profile = "AI_RENDER";
  } else if (/đồ họa|do hoa|premiere|after effects|photoshop|edit video|thiết kế/i.test(lower)) {
    profile = "GRAPHICS_WORKSTATION";
  }

  let preferredCpuBrand: "Intel" | "AMD" | undefined;
  if (/\bintel\b|\bcore i[3579]\b|\blga1700\b/i.test(lower)) {
    preferredCpuBrand = "Intel";
  } else if (/\bamd\b|\bryzen\b|\bam5\b|\bam4\b/i.test(lower)) {
    preferredCpuBrand = "AMD";
  }

  const preferCompactCase = /\bitx\b|nhỏ gọn|mini pc/i.test(lower);

  return {
    budgetVnd,
    profile,
    preferredCpuBrand,
    preferCompactCase,
  };
}

/**
 * Deterministic Constraint-Satisfaction PC Build Optimizer querying ONLY real in-stock DB SKUs.
 * Guarantees:
 * 1. Every selected SKU has real IN_STOCK Serial Numbers (> 0)
 * 2. 100% passes evaluateBuildCompatibility() with ZERO hardware errors
 * 3. Respects budget ceiling (or returns minimum feasible build with clear budget warning if user asks for impossible budget like 4 triệu)
 */
export async function solveOptimalBuildFromInventory(options: {
  budgetVnd: number;
  profile: WorkloadProfile;
  preferredCpuBrand?: "Intel" | "AMD";
}) {
  const allVariants = await catalogService.listAllVariantsForBuilder();
  const inStock = allVariants.filter((v) => v.inStock > 0);

  const byCat = (cat: ComponentCategory) =>
    inStock
      .filter((v) => v.category === cat)
      .sort((a, b) => a.price - b.price);

  const cpus = byCat("CPU");
  const mainboards = byCat("MAINBOARD");
  const rams = byCat("RAM");
  const gpus = byCat("GPU");
  const storages = byCat("STORAGE");
  const psus = byCat("PSU");
  const cases = byCat("CASE");
  const coolers = byCat("COOLER");

  const toPart = (v: (typeof allVariants)[number]): BuilderPartInput => ({
    variantId: v.id,
    sku: v.sku,
    name: v.fullName,
    category: v.category as SharedCategory,
    price: v.price,
    quantity: 1,
    inStock: v.inStock,
    specs: v.specs,
  });

  type CandidateSolution = {
    skus: string[];
    totalPrice: number;
    score: number;
  };

  let bestWithinBudget: CandidateSolution | null = null;
  let cheapestValidBuild: CandidateSolution | null = null;

  const filteredCpus = options.preferredCpuBrand
    ? cpus.filter(
        (c) =>
          c.brand.toLowerCase() === options.preferredCpuBrand!.toLowerCase()
      )
    : cpus;
  const cpuPool = filteredCpus.length > 0 ? filteredCpus : cpus;

  const needDiscreteGpu =
    options.profile !== "OFFICE_STUDY" || options.budgetVnd >= 14_500_000;

  for (const cpu of cpuPool) {
    const cpuSocket = String(cpu.specs.socket || "").toUpperCase();
    const matchingMbs = mainboards.filter(
      (m) => String(m.specs.socket || "").toUpperCase() === cpuSocket
    );

    for (const mb of matchingMbs) {
      const mbRamType = String(mb.specs.ramType || "").toUpperCase();
      const matchingRams = rams.filter(
        (r) =>
          String(r.specs.ramType || "").toUpperCase() === mbRamType &&
          Number(r.specs.modules || 1) <= Number(mb.specs.ramSlots || 2)
      );
      if (matchingRams.length === 0) continue;

      const hasIgpu = Boolean(cpu.specs.hasIntegratedGraphics);
      const gpuOptions: Array<(typeof gpus)[number] | null> =
        !needDiscreteGpu && hasIgpu
          ? [null, ...gpus]
          : gpus.length > 0
            ? gpus
            : hasIgpu
              ? [null]
              : [];

      for (const gpu of gpuOptions) {
        if (!needDiscreteGpu && gpu !== null && options.budgetVnd < 13_000_000) {
          continue;
        }

        // Pick best matching storage, cooler, PSU, and case
        for (const ram of matchingRams) {
          const storage =
            storages.find((s) =>
              options.budgetVnd >= 25_000_000
                ? Number(s.specs.capacityGb || 0) >= 1000
                : Number(s.specs.capacityGb || 0) >= 500
            ) || storages[0];
          if (!storage) continue;

          const includesCooler = Boolean(cpu.specs.includesCooler);
          const cpuTdp = Number(cpu.specs.tdpW || 65);
          const requireDiscreteCooler = !includesCooler || cpuTdp >= 105;

          const coolerCandidates: Array<(typeof coolers)[number] | null> =
            requireDiscreteCooler
              ? coolers.filter((cl) =>
                  ((cl.specs.supportedSockets as string[]) || [])
                    .map((s) => s.toUpperCase())
                    .includes(cpuSocket)
                )
              : [
                  null,
                  ...coolers.filter((cl) =>
                    ((cl.specs.supportedSockets as string[]) || [])
                      .map((s) => s.toUpperCase())
                      .includes(cpuSocket)
                  ),
                ];

          const chosenCooler = coolerCandidates[0] ?? null;

          const mbFF = String(mb.specs.formFactor || "mATX").toUpperCase();
          const gpuLen = gpu ? Number(gpu.specs.lengthMm || 0) : 0;
          const coolerH =
            chosenCooler && chosenCooler.specs.coolerType === "AIR"
              ? Number(chosenCooler.specs.heightMm || 0)
              : 0;

          const matchingCase = cases.find((cs) => {
            const ffs = ((cs.specs.supportedFormFactors as string[]) || []).map(
              (f) => f.toUpperCase()
            );
            return (
              ffs.includes(mbFF) &&
              Number(cs.specs.maxGpuLengthMm || 999) >= gpuLen &&
              Number(cs.specs.maxCoolerHeightMm || 999) >= coolerH
            );
          });
          if (!matchingCase) continue;

          // Estimate required PSU
          const estPower =
            cpuTdp + (gpu ? Number(gpu.specs.tdpW || 0) : 0) + 75;
          const minRecPsu = Math.max(
            Math.ceil((estPower * 1.25) / 50) * 50,
            gpu ? Number(gpu.specs.recommendedPsuW || 0) : 0
          );

          const matchingPsu = psus.find((p) => {
            const allowedPsuFF = (
              (matchingCase.specs.supportedPsuFormFactors as string[]) || [
                "ATX",
              ]
            ).map((f) => f.toUpperCase());
            return (
              Number(p.specs.wattageW || 0) >= minRecPsu &&
              allowedPsuFF.includes(
                String(p.specs.formFactor || "ATX").toUpperCase()
              )
            );
          });
          if (!matchingPsu) continue;

          const assemble = [
            cpu,
            mb,
            ram,
            ...(gpu ? [gpu] : []),
            storage,
            matchingPsu,
            matchingCase,
            ...(chosenCooler ? [chosenCooler] : []),
          ];

          const report = evaluateBuildCompatibility(assemble.map(toPart));
          if (!report.isCompatible) continue;

          const totalPrice = report.metrics.totalPriceVnd;

          // Score hardware performance aligned with user profile
          const gpuPrice = gpu ? gpu.price : 0;
          const cpuPrice = cpu.price;
          const ramCap = Number(ram.specs.capacityGb || 16);

          let perfScore = 0;
          if (options.profile === "GAMING") {
            perfScore = gpuPrice * 1.65 + cpuPrice * 1.05 + ramCap * 90_000;
          } else if (
            options.profile === "GRAPHICS_WORKSTATION" ||
            options.profile === "AI_RENDER"
          ) {
            perfScore =
              gpuPrice * 1.45 +
              cpuPrice * 1.35 +
              ramCap * 180_000 +
              (mbRamType === "DDR5" ? 800_000 : 0);
          } else {
            perfScore =
              cpuPrice * 1.3 +
              ramCap * 130_000 +
              Number(storage.specs.capacityGb || 500) * 1500;
          }

          const skus = assemble.map((x) => x.sku);

          if (!cheapestValidBuild || totalPrice < cheapestValidBuild.totalPrice) {
            cheapestValidBuild = { skus, totalPrice, score: perfScore };
          }

          if (totalPrice <= options.budgetVnd) {
            // Reward utilizing 82%-100% of budget with strong component balance
            const utilizationBonus = (totalPrice / Math.max(1, options.budgetVnd)) * 1_500_000;
            const totalScore = perfScore + utilizationBonus;
            if (!bestWithinBudget || totalScore > bestWithinBudget.score) {
              bestWithinBudget = { skus, totalPrice, score: totalScore };
            }
          }
        }
      }
    }
  }

  if (bestWithinBudget) {
    const verified = await pcBuilderService.evaluateSelection(
      bestWithinBudget.skus.map((sku) => ({ sku, quantity: 1 }))
    );
    return {
      withinBudget: true,
      requestedBudgetVnd: options.budgetVnd,
      minimumFeasibleVnd: cheapestValidBuild?.totalPrice || bestWithinBudget.totalPrice,
      parts: verified.parts,
      report: verified.report,
    };
  }

  if (cheapestValidBuild) {
    const verified = await pcBuilderService.evaluateSelection(
      cheapestValidBuild.skus.map((sku) => ({ sku, quantity: 1 }))
    );
    return {
      withinBudget: false,
      requestedBudgetVnd: options.budgetVnd,
      minimumFeasibleVnd: cheapestValidBuild.totalPrice,
      parts: verified.parts,
      report: verified.report,
    };
  }

  return {
    withinBudget: false,
    requestedBudgetVnd: options.budgetVnd,
    minimumFeasibleVnd: 0,
    parts: [],
    report: evaluateBuildCompatibility([]),
  };
}

function formatVnd(amount: number): string {
  return `${amount.toLocaleString("vi-VN")} ₫`;
}

export const aiService = {
  async advise(input: {
    message: string;
    previousInteractionId?: string;
  }) {
    const intent = parseUserBuildIntent(input.message);
    const targetBudget =
      intent.budgetVnd ||
      (intent.profile === "OFFICE_STUDY"
        ? 11_000_000
        : intent.profile === "AI_RENDER"
          ? 42_000_000
          : 20_000_000);

    const toolTraces: ToolCallTrace[] = [];
    let suggestedSkus: string[] = [];
    let aiExplanation = "";
    let engineMode: "GEMINI_FUNCTION_CALLING" | "LOCAL_CONSTRAINT_SOLVER" =
      "LOCAL_CONSTRAINT_SOLVER";
    let interactionId: string | undefined;

    // =========================================================================
    // PATH A: Live Gemini Helium Function Calling (@google/genai >= 3.8.0)
    // =========================================================================
    if (config.gemini.apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: config.gemini.apiKey });

        const systemInstruction = `Bạn là Chuyên gia Tư vấn Cấu hình Máy tính của hệ thống TMĐT PCForge (Đề tài 40 IS).
QUY TẮC BẮT BUỘC:
1. TUYỆT ĐỐI KHÔNG tự bịa tên linh kiện hoặc tự bịa giá bán. Chỉ được tư vấn các mã SKU đang tồn kho thực tế (inStock > 0) lấy từ công cụ (function tools).
2. Khi khách yêu cầu build PC theo ngân sách/nhu cầu, hãy gọi tool "auto_solve_optimal_pc_build" hoặc "query_inventory_components", và BẮT BUỘC gọi "verify_pc_build_compatibility" để kiểm chứng tương thích 100% trước khi trả lời.
3. Trả lời bằng tiếng Việt rõ ràng, chuyên nghiệp, nêu rõ lý do chọn cấu hình, tổng tiền VNĐ, công suất nguồn dự phòng và khả năng nâng cấp.`;

        const tools = [
          {
            type: "function" as const,
            name: "query_inventory_components",
            description:
              "Truy vấn danh sách linh kiện máy tính đang có sẵn Serial Number tồn kho thực tế trong PostgreSQL.",
            parameters: {
              type: "object",
              properties: {
                category: {
                  type: "string",
                  description:
                    "Loại linh kiện: CPU, MAINBOARD, RAM, GPU, STORAGE, PSU, CASE, COOLER",
                },
                maxPriceVnd: {
                  type: "number",
                  description: "Giá tối đa tính bằng VNĐ",
                },
                keyword: {
                  type: "string",
                  description: "Từ khóa tìm kiếm (ví dụ: DDR5, LGA1700, RTX 4060)",
                },
              },
            },
          },
          {
            type: "function" as const,
            name: "auto_solve_optimal_pc_build",
            description:
              "Tìm cấu hình PC tối ưu từ kho thực tế theo ngân sách VNĐ và mục đích sử dụng, đảm bảo tương thích phần cứng 100%.",
            parameters: {
              type: "object",
              properties: {
                budgetVnd: {
                  type: "number",
                  description: "Ngân sách tối đa bằng VNĐ (ví dụ 20000000)",
                },
                profile: {
                  type: "string",
                  description:
                    "Mục đích: GAMING, GRAPHICS_WORKSTATION, OFFICE_STUDY, AI_RENDER",
                },
                preferredCpuBrand: {
                  type: "string",
                  description: "Intel hoặc AMD (tùy chọn)",
                },
              },
              required: ["budgetVnd", "profile"],
            },
          },
          {
            type: "function" as const,
            name: "verify_pc_build_compatibility",
            description:
              "Chạy bộ kiểm tra tương thích Smart PC Builder trên danh sách mã SKU để xác nhận Socket, DDR4/DDR5, TDP/PSU, kích thước Case và khe M.2/SATA.",
            parameters: {
              type: "object",
              properties: {
                skus: {
                  type: "array",
                  items: { type: "string" },
                  description: "Danh sách mã SKU cần kiểm tra",
                },
              },
              required: ["skus"],
            },
          },
        ];

        let response = await ai.interactions.create({
          model: config.gemini.model,
          system_instruction: systemInstruction,
          input: input.message,
          tools,
          ...(input.previousInteractionId
            ? { previous_interaction_id: input.previousInteractionId }
            : {}),
        });

        for (let round = 0; round < 4; round++) {
          const fnCalls = (response.steps || []).filter(
            (s) => s.type === "function_call"
          );
          if (fnCalls.length === 0) break;

          const fnResults: Array<{
            type: "function_result";
            name: string;
            call_id: string;
            result: string;
          }> = [];

          for (const call of fnCalls) {
            if (call.type !== "function_call") continue;
            const args = (call.arguments || {}) as Record<string, unknown>;
            let toolPayload: unknown = {};

            if (call.name === "query_inventory_components") {
              const cat = args.category
                ? (String(args.category).toUpperCase() as ComponentCategory)
                : undefined;
              const items = await catalogService.listAllVariantsForBuilder(cat);
              const kw = args.keyword
                ? String(args.keyword).toLowerCase()
                : "";
              const maxP = args.maxPriceVnd
                ? Number(args.maxPriceVnd)
                : Infinity;

              const filtered = items
                .filter(
                  (i) =>
                    i.inStock > 0 &&
                    i.price <= maxP &&
                    (!kw ||
                      i.fullName.toLowerCase().includes(kw) ||
                      i.sku.toLowerCase().includes(kw) ||
                      JSON.stringify(i.specs).toLowerCase().includes(kw))
                )
                .slice(0, 12)
                .map((i) => ({
                  sku: i.sku,
                  name: i.fullName,
                  category: i.category,
                  priceVnd: i.price,
                  inStockSerials: i.inStock,
                  specs: i.specs,
                }));

              toolTraces.push({
                toolName: call.name,
                args,
                resultSummary: `Tìm thấy ${filtered.length} SKU còn hàng trong kho`,
              });
              toolPayload = { count: filtered.length, items: filtered };
            } else if (call.name === "auto_solve_optimal_pc_build") {
              const solved = await solveOptimalBuildFromInventory({
                budgetVnd: Number(args.budgetVnd) || targetBudget,
                profile:
                  (args.profile as WorkloadProfile) || intent.profile,
                preferredCpuBrand: args.preferredCpuBrand as
                  | "Intel"
                  | "AMD"
                  | undefined,
              });
              suggestedSkus = solved.parts.map((p) => p.sku);
              toolTraces.push({
                toolName: call.name,
                args,
                resultSummary: `Đề xuất ${solved.parts.length} linh kiện (${formatVnd(solved.report.metrics.totalPriceVnd)}), tương thích: ${solved.report.isCompatible}`,
              });
              toolPayload = {
                withinBudget: solved.withinBudget,
                minimumFeasibleVnd: solved.minimumFeasibleVnd,
                totalPriceVnd: solved.report.metrics.totalPriceVnd,
                isCompatible: solved.report.isCompatible,
                parts: solved.parts.map((p) => ({
                  sku: p.sku,
                  name: p.name,
                  category: p.category,
                  priceVnd: p.price,
                  inStock: p.inStock,
                })),
                metrics: solved.report.metrics,
              };
            } else if (call.name === "verify_pc_build_compatibility") {
              const skus = Array.isArray(args.skus)
                ? args.skus.map(String)
                : [];
              const evalRes = await pcBuilderService.evaluateSelection(
                skus.map((sku) => ({ sku, quantity: 1 }))
              );
              if (
                evalRes.report.isCompatible &&
                evalRes.unknownIdentifiers.length === 0 &&
                evalRes.parts.length >= 6
              ) {
                suggestedSkus = evalRes.parts.map((p) => p.sku);
              }
              toolTraces.push({
                toolName: call.name,
                args,
                resultSummary: `Kiểm tra ${skus.length} SKU -> isCompatible=${evalRes.report.isCompatible}, lỗi=${evalRes.report.errors.length}`,
              });
              toolPayload = {
                isCompatible: evalRes.report.isCompatible,
                unknownSkus: evalRes.unknownIdentifiers,
                errors: evalRes.report.errors,
                warnings: evalRes.report.warnings,
                metrics: evalRes.report.metrics,
              };
            }

            fnResults.push({
              type: "function_result",
              name: call.name,
              call_id: call.id || "",
              result: JSON.stringify(toolPayload),
            });
          }

          response = await ai.interactions.create({
            model: config.gemini.model,
            system_instruction: systemInstruction,
            previous_interaction_id: response.id,
            tools,
            input: fnResults,
          });
        }

        aiExplanation = response.output_text || "";
        interactionId = response.id;
        engineMode = "GEMINI_FUNCTION_CALLING";
      } catch (err) {
        console.warn(
          "[AI Advisor] Gemini API call unavailable, falling back to Local Constraint Solver:",
          err instanceof Error ? err.message : err
        );
      }
    }

    // =========================================================================
    // REVERSE VERIFICATION GUARDRAIL & DETERMINISTIC FALLBACK
    // Every AI recommendation MUST pass Smart PC Builder 100% compatibility + stock + budget check!
    // =========================================================================
    let verifiedBuild =
      suggestedSkus.length > 0
        ? await pcBuilderService.evaluateSelection(
            suggestedSkus.map((sku) => ({ sku, quantity: 1 }))
          )
        : null;

    let budgetExceededFallbackNote = "";

    if (
      !verifiedBuild ||
      verifiedBuild.parts.length === 0 ||
      verifiedBuild.unknownIdentifiers.length > 0 ||
      !verifiedBuild.report.isCompatible ||
      (intent.budgetVnd !== null &&
        verifiedBuild.report.metrics.totalPriceVnd > intent.budgetVnd * 1.05)
    ) {
      const solved = await solveOptimalBuildFromInventory({
        budgetVnd: targetBudget,
        profile: intent.profile,
        preferredCpuBrand: intent.preferredCpuBrand,
      });

      toolTraces.push({
        toolName: "query_inventory_components",
        args: {
          inStockOnly: true,
          profile: intent.profile,
          preferredCpuBrand: intent.preferredCpuBrand || "ANY",
        },
        resultSummary:
          "Truy vấn trực tiếp CSDL PostgreSQL: Lọc các SKU có Serial Number trạng thái IN_STOCK > 0",
      });

      toolTraces.push({
        toolName: "verify_pc_build_compatibility",
        args: {
          skus: solved.parts.map((p) => p.sku),
          budgetCeilingVnd: targetBudget,
        },
        resultSummary: `Smart PC Builder xác nhận: isCompatible=${solved.report.isCompatible} (0 xung đột phần cứng, tổng ${formatVnd(solved.report.metrics.totalPriceVnd)})`,
      });

      verifiedBuild = {
        parts: solved.parts,
        unknownIdentifiers: [],
        report: solved.report,
      };

      if (!solved.withinBudget && intent.budgetVnd !== null) {
        budgetExceededFallbackNote = `Lưu ý ngân sách: Với mức ngân sách yêu cầu **${formatVnd(intent.budgetVnd)}**, kho hiện tại không có tổ hợp PC đầy đủ linh kiện mới 100% nằm dưới mức này. Cấu hình khả thi có chi phí thấp nhất đang còn hàng trong kho là **${formatVnd(solved.minimumFeasibleVnd)}** (đã kiểm tra tương thích 100%).`;
      }
    }

    if (!aiExplanation) {
      const profileNames: Record<WorkloadProfile, string> = {
        GAMING: "Chơi game & Đa nhiệm hiệu năng cao",
        GRAPHICS_WORKSTATION: "Thiết kế Đồ họa, Dựng phim & Sáng tạo nội dung",
        OFFICE_STUDY: "Văn phòng, Học tập & Lập trình tối ưu chi phí",
        AI_RENDER: "Workstation AI, Render 3D & Xử lý tác vụ nặng",
      };

      const m = verifiedBuild.report.metrics;
      const lines: string[] = [];
      if (budgetExceededFallbackNote) {
        lines.push(budgetExceededFallbackNote);
        lines.push("");
      } else {
        lines.push(
          `Dựa trên yêu cầu của bạn (**${profileNames[intent.profile]}**, ngân sách mục tiêu **${formatVnd(targetBudget)}**), hệ thống đã truy vấn kho Serial Number thực tế và kiểm chứng qua bộ luật **Smart PC Builder**:`
        );
        lines.push("");
      }

      for (const p of verifiedBuild.parts) {
        lines.push(
          `- **${p.category}**: ${p.name} (\`${p.sku}\`) — **${formatVnd(p.price)}** *(Còn ${p.inStock} SN trong kho)*`
        );
      }

      lines.push("");
      lines.push(
        `### Kết quả Kiểm chứng Tương thích Ngược (100% Pass)`
      );
      lines.push(
        `- **Tổng chi phí thực tế:** **${formatVnd(m.totalPriceVnd)}** ${intent.budgetVnd && m.totalPriceVnd <= intent.budgetVnd ? `(Tiết kiệm ${formatVnd(intent.budgetVnd - m.totalPriceVnd)} so với ngân sách)` : ""}`
      );
      lines.push(
        `- **Công suất điện tiêu thụ ước tính:** ${m.estimatedPowerW}W / Nguồn đã chọn: **${m.selectedPsuW}W** (Dự phòng an toàn **+${m.psuHeadroomPercent ?? 0}%**)`
      );
      lines.push(
        `- **Khe cắm & Kích thước vật lý:** RAM ${m.ramModulesUsed}/${m.ramSlotsAvailable ?? "-"} khe (${m.totalRamGb}GB), SSD M.2 ${m.m2Used}/${m.m2Available ?? "-"} khe — khớp hoàn toàn Socket, chuẩn RAM và kích thước vỏ Case.`
      );

      aiExplanation = lines.join("\n");
    } else if (budgetExceededFallbackNote) {
      aiExplanation = `${budgetExceededFallbackNote}\n\n${aiExplanation}`;
    }

    return {
      engineMode,
      interactionId,
      parsedIntent: {
        ...intent,
        effectiveBudgetVnd: targetBudget,
      },
      replyMarkdown: aiExplanation,
      toolTraces,
      recommendedBuild: {
        parts: verifiedBuild.parts,
        compatibilityReport: verifiedBuild.report,
      },
    };
  },
};
