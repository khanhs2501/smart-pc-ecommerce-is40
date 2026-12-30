import {
  BuilderPartInput,
  CaseSpecs,
  CompatibilityIssue,
  CompatibilityReport,
  ComponentCategory,
  CoolerSpecs,
  CpuSpecs,
  GpuSpecs,
  MainboardFormFactor,
  MainboardSpecs,
  PsuSpecs,
  RamSpecs,
  StorageSpecs,
} from "./types";

const BASE_SYSTEM_OVERHEAD_W = 50; // Mainboard VRM, fans, USB controllers

function asSpecs<T>(raw: Record<string, unknown> | undefined): T | null {
  if (!raw || typeof raw !== "object") return null;
  return raw as unknown as T;
}

/**
 * Smart PC Builder Constraint Engine
 * Evaluates hardware compatibility across all 5 core constraint groups required by IS-40:
 * 1. CPU Socket & Chipset/BIOS vs Mainboard
 * 2. RAM Standard (DDR4/DDR5), Physical Slot Count, Max Capacity & Bus Speed vs Mainboard & CPU
 * 3. Power Supply (PSU) Wattage & 12VHPWR connector vs Total TDP + 25% Headroom
 * 4. Physical Dimensions: Mainboard Form Factor (ATX/mATX/ITX), GPU Length (mm), Air Cooler Height / AIO Radiator (mm) vs Case
 * 5. Storage Interfaces: M.2 NVMe slot count & SATA port count vs Mainboard
 */
export function evaluateBuildCompatibility(
  parts: BuilderPartInput[]
): CompatibilityReport {
  const issues: CompatibilityIssue[] = [];

  const activeParts = parts.filter((p) => p && p.quantity > 0);
  const byCategory = (cat: ComponentCategory) =>
    activeParts.filter((p) => p.category === cat);

  const cpuPart = byCategory("CPU")[0];
  const mbPart = byCategory("MAINBOARD")[0];
  const ramParts = byCategory("RAM");
  const gpuPart = byCategory("GPU")[0];
  const psuPart = byCategory("PSU")[0];
  const casePart = byCategory("CASE")[0];
  const storageParts = byCategory("STORAGE");
  const coolerPart = byCategory("COOLER")[0];

  // Stock availability check
  for (const part of activeParts) {
    if (typeof part.inStock === "number" && part.inStock < part.quantity) {
      issues.push({
        code: "INSUFFICIENT_STOCK",
        severity: "ERROR",
        ruleGroup: "INVENTORY",
        message: `Linh kiện "${part.name}" (${part.sku}) chỉ còn ${part.inStock} sản phẩm khả dụng theo Serial Number (yêu cầu: ${part.quantity}).`,
        involvedCategories: [part.category],
      });
    }
  }

  // Multiple single-slot violations
  for (const singleCat of [
    "CPU",
    "MAINBOARD",
    "PSU",
    "CASE",
    "COOLER",
  ] as ComponentCategory[]) {
    const items = byCategory(singleCat);
    const totalQty = items.reduce((s, i) => s + i.quantity, 0);
    if (totalQty > 1) {
      issues.push({
        code: `MULTIPLE_${singleCat}_SELECTED`,
        severity: "ERROR",
        ruleGroup: "SOCKET_CHIPSET",
        message: `Một bộ PC tiêu chuẩn chỉ được chọn 1 ${singleCat} (hiện đang chọn ${totalQty}).`,
        involvedCategories: [singleCat],
      });
    }
  }

  const cpu = asSpecs<CpuSpecs>(cpuPart?.specs);
  const mb = asSpecs<MainboardSpecs>(mbPart?.specs);
  const gpu = asSpecs<GpuSpecs>(gpuPart?.specs);
  const psu = asSpecs<PsuSpecs>(psuPart?.specs);
  const pcCase = asSpecs<CaseSpecs>(casePart?.specs);
  const cooler = asSpecs<CoolerSpecs>(coolerPart?.specs);

  // =========================================================================
  // RULE GROUP 1: CPU <-> Mainboard Socket, Chipset & BIOS
  // =========================================================================
  if (cpu && mb) {
    if (
      String(cpu.socket).toUpperCase() !== String(mb.socket).toUpperCase()
    ) {
      issues.push({
        code: "CPU_MAINBOARD_SOCKET_MISMATCH",
        severity: "ERROR",
        ruleGroup: "SOCKET_CHIPSET",
        message: `Xung đột Socket: CPU "${cpuPart.name}" dùng socket ${cpu.socket} không lắp được trên Mainboard "${mbPart.name}" dùng socket ${mb.socket}.`,
        involvedCategories: ["CPU", "MAINBOARD"],
      });
    } else {
      if (
        Array.isArray(cpu.supportedChipsets) &&
        cpu.supportedChipsets.length > 0 &&
        mb.chipset &&
        !cpu.supportedChipsets
          .map((c) => c.toUpperCase())
          .includes(String(mb.chipset).toUpperCase())
      ) {
        issues.push({
          code: "CPU_CHIPSET_INCOMPATIBLE",
          severity: "ERROR",
          ruleGroup: "SOCKET_CHIPSET",
          message: `Chipset ${mb.chipset} trên Mainboard "${mbPart.name}" không hỗ trợ dòng CPU "${cpuPart.name}".`,
          involvedCategories: ["CPU", "MAINBOARD"],
        });
      }

      if (
        Array.isArray(mb.supportedGenerations) &&
        mb.supportedGenerations.length > 0 &&
        cpu.generation &&
        !mb.supportedGenerations.includes(cpu.generation)
      ) {
        issues.push({
          code: "MAINBOARD_BIOS_GENERATION_MISMATCH",
          severity: "WARNING",
          ruleGroup: "SOCKET_CHIPSET",
          message: `Mainboard "${mbPart.name}" cần kiểm tra hoặc cập nhật BIOS để nhận diện tối ưu CPU thế hệ "${cpu.generation}".`,
          involvedCategories: ["CPU", "MAINBOARD"],
        });
      } else if (mb.biosNote) {
        issues.push({
          code: "MAINBOARD_BIOS_NOTE",
          severity: "INFO",
          ruleGroup: "SOCKET_CHIPSET",
          message: `Lưu ý BIOS Mainboard: ${mb.biosNote}`,
          involvedCategories: ["CPU", "MAINBOARD"],
        });
      }
    }
  }

  // =========================================================================
  // RULE GROUP 2: RAM Standard (DDR4/DDR5), Slots, Max Capacity & Bus Speed
  // =========================================================================
  let ramModulesUsed = 0;
  let totalRamGb = 0;
  const distinctRamTypes = new Set<string>();

  for (const rp of ramParts) {
    const rs = asSpecs<RamSpecs>(rp.specs);
    if (!rs) continue;
    distinctRamTypes.add(String(rs.ramType).toUpperCase());
    ramModulesUsed += (Number(rs.modules) || 1) * rp.quantity;
    totalRamGb += (Number(rs.capacityGb) || 0) * rp.quantity;

    if (
      mb &&
      String(rs.ramType).toUpperCase() !== String(mb.ramType).toUpperCase()
    ) {
      issues.push({
        code: "RAM_MAINBOARD_DDR_MISMATCH",
        severity: "ERROR",
        ruleGroup: "RAM_COMPATIBILITY",
        message: `Sai chuẩn RAM: "${rp.name}" là chuẩn ${rs.ramType}, không tương thích với Mainboard "${mbPart.name}" hỗ trợ ${mb.ramType}.`,
        involvedCategories: ["RAM", "MAINBOARD"],
      });
    }

    if (
      cpu &&
      Array.isArray(cpu.supportedRamTypes) &&
      cpu.supportedRamTypes.length > 0 &&
      !cpu.supportedRamTypes
        .map((t) => t.toUpperCase())
        .includes(String(rs.ramType).toUpperCase())
    ) {
      issues.push({
        code: "RAM_CPU_IMC_MISMATCH",
        severity: "ERROR",
        ruleGroup: "RAM_COMPATIBILITY",
        message: `Bộ điều khiển bộ nhớ của CPU "${cpuPart.name}" chỉ hỗ trợ ${cpu.supportedRamTypes.join("/")}, không hỗ trợ RAM ${rs.ramType}.`,
        involvedCategories: ["RAM", "CPU"],
      });
    }

    if (
      mb &&
      String(rs.ramType).toUpperCase() === String(mb.ramType).toUpperCase() &&
      Number(rs.busMhz) > Number(mb.maxRamBusMhz)
    ) {
      issues.push({
        code: "RAM_BUS_EXCEEDS_MAINBOARD_MAX",
        severity: "WARNING",
        ruleGroup: "RAM_COMPATIBILITY",
        message: `RAM "${rp.name}" có tốc độ Bus ${rs.busMhz}MHz cao hơn mức tối đa ${mb.maxRamBusMhz}MHz của Mainboard "${mbPart.name}" (RAM sẽ tự hạ xung về ${mb.maxRamBusMhz}MHz).`,
        involvedCategories: ["RAM", "MAINBOARD"],
      });
    }
  }

  if (distinctRamTypes.size > 1) {
    issues.push({
      code: "MIXED_RAM_STANDARDS",
      severity: "ERROR",
      ruleGroup: "RAM_COMPATIBILITY",
      message: `Không thể lắp lẫn lộn nhiều chuẩn RAM (${Array.from(distinctRamTypes).join(" & ")}) trong cùng một cấu hình.`,
      involvedCategories: ["RAM"],
    });
  }

  if (mb && ramModulesUsed > Number(mb.ramSlots)) {
    issues.push({
      code: "RAM_SLOTS_EXCEEDED",
      severity: "ERROR",
      ruleGroup: "RAM_COMPATIBILITY",
      message: `Vượt quá số khe cắm RAM: Tổng số thanh RAM đã chọn là ${ramModulesUsed} thanh, nhưng Mainboard "${mbPart.name}" chỉ có ${mb.ramSlots} khe RAM.`,
      involvedCategories: ["RAM", "MAINBOARD"],
    });
  }

  if (mb && totalRamGb > Number(mb.maxRamGb)) {
    issues.push({
      code: "RAM_CAPACITY_EXCEEDED",
      severity: "ERROR",
      ruleGroup: "RAM_COMPATIBILITY",
      message: `Tổng dung lượng RAM (${totalRamGb}GB) vượt quá mức hỗ trợ tối đa ${mb.maxRamGb}GB của Mainboard "${mbPart.name}".`,
      involvedCategories: ["RAM", "MAINBOARD"],
    });
  }

  // =========================================================================
  // RULE GROUP 5: Storage Slots (M.2 NVMe & SATA) vs Mainboard
  // =========================================================================
  let m2Used = 0;
  let sataUsed = 0;

  for (const sp of storageParts) {
    const ss = asSpecs<StorageSpecs>(sp.specs);
    if (!ss) continue;
    if (ss.interface === "M2_NVME") {
      m2Used += sp.quantity;
    } else if (ss.interface === "SATA") {
      sataUsed += sp.quantity;
    }
  }

  if (mb && m2Used > Number(mb.m2Slots)) {
    issues.push({
      code: "M2_SLOTS_EXCEEDED",
      severity: "ERROR",
      ruleGroup: "STORAGE_SLOTS",
      message: `Thiếu khe M.2 NVMe: Đã chọn ${m2Used} ổ SSD M.2 nhưng Mainboard "${mbPart.name}" chỉ có ${mb.m2Slots} khe M.2.`,
      involvedCategories: ["STORAGE", "MAINBOARD"],
    });
  }

  if (mb && sataUsed > Number(mb.sataPorts)) {
    issues.push({
      code: "SATA_PORTS_EXCEEDED",
      severity: "ERROR",
      ruleGroup: "STORAGE_SLOTS",
      message: `Thiếu cổng SATA: Đã chọn ${sataUsed} ổ cứng SATA nhưng Mainboard "${mbPart.name}" chỉ có ${mb.sataPorts} cổng SATA.`,
      involvedCategories: ["STORAGE", "MAINBOARD"],
    });
  }

  // =========================================================================
  // RULE GROUP 4: Physical Dimensions (Mainboard, GPU, Cooler, PSU vs Case)
  // =========================================================================
  if (mb && pcCase) {
    const supportedFF = (pcCase.supportedFormFactors || []).map((f) =>
      String(f).toUpperCase()
    );
    if (!supportedFF.includes(String(mb.formFactor).toUpperCase())) {
      issues.push({
        code: "CASE_MAINBOARD_FORM_FACTOR_MISMATCH",
        severity: "ERROR",
        ruleGroup: "PHYSICAL_CLEARANCE",
        message: `Kích thước Mainboard không vừa vỏ Case: Mainboard "${mbPart.name}" chuẩn ${mb.formFactor}, nhưng vỏ Case "${casePart.name}" chỉ hỗ trợ [${(pcCase.supportedFormFactors || [] as MainboardFormFactor[]).join(", ")}].`,
        involvedCategories: ["MAINBOARD", "CASE"],
      });
    }
  }

  if (gpu && pcCase) {
    if (Number(gpu.lengthMm) > Number(pcCase.maxGpuLengthMm)) {
      issues.push({
        code: "CASE_GPU_LENGTH_EXCEEDED",
        severity: "ERROR",
        ruleGroup: "PHYSICAL_CLEARANCE",
        message: `Card đồ họa quá dài so với Case: VGA "${gpuPart.name}" dài ${gpu.lengthMm}mm, vượt quá giới hạn ${pcCase.maxGpuLengthMm}mm của vỏ Case "${casePart.name}".`,
        involvedCategories: ["GPU", "CASE"],
      });
    }
  }

  if (cooler && cpu) {
    const supportedSockets = (cooler.supportedSockets || []).map((s) =>
      String(s).toUpperCase()
    );
    if (
      supportedSockets.length > 0 &&
      !supportedSockets.includes(String(cpu.socket).toUpperCase())
    ) {
      issues.push({
        code: "COOLER_SOCKET_UNSUPPORTED",
        severity: "ERROR",
        ruleGroup: "PHYSICAL_CLEARANCE",
        message: `Ngàm tản nhiệt "${coolerPart.name}" hỗ trợ [${cooler.supportedSockets.join(", ")}], không khớp với socket ${cpu.socket} của CPU.`,
        involvedCategories: ["COOLER", "CPU"],
      });
    }

    if (
      Number(cooler.maxTdpW) > 0 &&
      Number(cpu.tdpW) > Number(cooler.maxTdpW)
    ) {
      issues.push({
        code: "COOLER_TDP_INSUFFICIENT",
        severity: "WARNING",
        ruleGroup: "COOLING_GRAPHICS",
        message: `Tản nhiệt "${coolerPart.name}" (công suất tản ${cooler.maxTdpW}W) có thể bị quá nhiệt khi tải nặng với CPU "${cpuPart.name}" (TDP ${cpu.tdpW}W).`,
        involvedCategories: ["COOLER", "CPU"],
      });
    }
  }

  if (cooler && pcCase) {
    if (
      cooler.coolerType === "AIR" &&
      Number(cooler.heightMm) > Number(pcCase.maxCoolerHeightMm)
    ) {
      issues.push({
        code: "CASE_COOLER_HEIGHT_EXCEEDED",
        severity: "ERROR",
        ruleGroup: "PHYSICAL_CLEARANCE",
        message: `Tản nhiệt khí quá cao: "${coolerPart.name}" cao ${cooler.heightMm}mm, vượt quá chiều cao tản tối đa ${pcCase.maxCoolerHeightMm}mm của vỏ Case "${casePart.name}" (cấn nắp hông).`,
        involvedCategories: ["COOLER", "CASE"],
      });
    }
    if (
      cooler.coolerType === "AIO" &&
      Number(cooler.radiatorSizeMm) > Number(pcCase.maxRadiatorMm)
    ) {
      issues.push({
        code: "CASE_RADIATOR_SIZE_EXCEEDED",
        severity: "ERROR",
        ruleGroup: "PHYSICAL_CLEARANCE",
        message: `Két nước AIO quá lớn: "${coolerPart.name}" dùng radiator ${cooler.radiatorSizeMm}mm, nhưng vỏ Case "${casePart.name}" chỉ hỗ trợ tối đa ${pcCase.maxRadiatorMm}mm.`,
        involvedCategories: ["COOLER", "CASE"],
      });
    }
  }

  if (psu && pcCase && Array.isArray(pcCase.supportedPsuFormFactors)) {
    const allowedPsuFF = pcCase.supportedPsuFormFactors.map((f) =>
      String(f).toUpperCase()
    );
    if (
      allowedPsuFF.length > 0 &&
      !allowedPsuFF.includes(String(psu.formFactor).toUpperCase())
    ) {
      issues.push({
        code: "CASE_PSU_FORM_FACTOR_MISMATCH",
        severity: "ERROR",
        ruleGroup: "PHYSICAL_CLEARANCE",
        message: `Nguồn "${psuPart.name}" chuẩn ${psu.formFactor} không lắp vừa khoang nguồn của Case "${casePart.name}" (chỉ hỗ trợ ${pcCase.supportedPsuFormFactors.join(", ")}).`,
        involvedCategories: ["PSU", "CASE"],
      });
    }
  }

  // =========================================================================
  // RULE GROUP 3: Power Supply (PSU) vs Total TDP + Safety Headroom (25%)
  // =========================================================================
  const cpuTdpW = Number(cpu?.tdpW) || 0;
  const gpuTdpW = Number(gpu?.tdpW) || 0;
  const coolerOverheadW = cooler ? (cooler.coolerType === "AIO" ? 18 : 8) : 6;
  const storageCount = m2Used + sataUsed;
  const otherComponentsW =
    activeParts.length > 0
      ? BASE_SYSTEM_OVERHEAD_W +
        ramModulesUsed * 6 +
        storageCount * 7 +
        coolerOverheadW
      : 0;

  const estimatedPowerW =
    activeParts.length > 0 ? cpuTdpW + gpuTdpW + otherComponentsW : 0;

  // Recommended PSU accounts for 25% transient headroom + GPU vendor recommendation
  const headroomBasedW = Math.ceil((estimatedPowerW * 1.25) / 50) * 50;
  const gpuVendorMinW = Number(gpu?.recommendedPsuW) || 0;
  const recommendedPsuW = Math.max(headroomBasedW, gpuVendorMinW);
  const selectedPsuW = Number(psu?.wattageW) || 0;

  let psuHeadroomPercent: number | null = null;
  if (psu && estimatedPowerW > 0) {
    psuHeadroomPercent = Math.round(
      ((selectedPsuW - estimatedPowerW) / estimatedPowerW) * 100
    );

    if (selectedPsuW < Math.ceil(estimatedPowerW * 1.1)) {
      issues.push({
        code: "PSU_WATTAGE_INSUFFICIENT",
        severity: "ERROR",
        ruleGroup: "POWER_SUPPLY",
        message: `Nguồn không đủ công suất: Hệ thống tiêu thụ ước tính ${estimatedPowerW}W (cần dự phòng tối thiểu ${recommendedPsuW}W), nhưng nguồn "${psuPart.name}" chỉ đạt ${selectedPsuW}W — nguy cơ sập nguồn khi full-load.`,
        involvedCategories: ["PSU", "CPU", "GPU"],
      });
    } else if (selectedPsuW < recommendedPsuW) {
      issues.push({
        code: "PSU_HEADROOM_LOW",
        severity: "WARNING",
        ruleGroup: "POWER_SUPPLY",
        message: `Khoảng dự phòng nguồn thấp: Nguồn "${psuPart.name}" (${selectedPsuW}W) cao hơn mức tiêu thụ ${estimatedPowerW}W nhưng thấp hơn mức khuyến nghị an toàn ${recommendedPsuW}W (dự phòng hiện tại: ${psuHeadroomPercent}%).`,
        involvedCategories: ["PSU", "GPU"],
      });
    }

    if (gpu?.powerConnector === "12VHPWR" && !psu.has12vhpwr) {
      issues.push({
        code: "PSU_MISSING_NATIVE_12VHPWR",
        severity: "WARNING",
        ruleGroup: "POWER_SUPPLY",
        message: `VGA "${gpuPart.name}" dùng cổng cấp nguồn chuẩn mới 12VHPWR (PCIe 5.0), trong khi nguồn "${psuPart.name}" không có dây 12VHPWR nguyên bản (cần dùng cáp chuyển đi kèm VGA).`,
        involvedCategories: ["PSU", "GPU"],
      });
    }
  }

  // =========================================================================
  // RULE GROUP 6: Essential Cooler & Display Output Sanity Checks
  // =========================================================================
  if (cpu && !cpu.includesCooler && !cooler) {
    issues.push({
      code: "CPU_REQUIRES_DISCRETE_COOLER",
      severity: "WARNING",
      ruleGroup: "COOLING_GRAPHICS",
      message: `CPU "${cpuPart.name}" không kèm tản nhiệt zin trong hộp — bạn cần chọn thêm Tản nhiệt CPU (Cooler) để máy hoạt động.`,
      involvedCategories: ["CPU", "COOLER"],
    });
  }

  if (cpu && !cpu.hasIntegratedGraphics && !gpu) {
    issues.push({
      code: "CPU_NO_IGPU_REQUIRES_DISCRETE_GPU",
      severity: "ERROR",
      ruleGroup: "COOLING_GRAPHICS",
      message: `CPU "${cpuPart.name}" (dòng F/không có iGPU) bắt buộc phải lắp thêm Card đồ họa rời (VGA) để xuất hình ảnh ra màn hình.`,
      involvedCategories: ["CPU", "GPU"],
    });
  }

  // Missing essential categories for a bootable full PC
  const missingEssentialCategories: ComponentCategory[] = [];
  for (const reqCat of [
    "CPU",
    "MAINBOARD",
    "RAM",
    "STORAGE",
    "PSU",
    "CASE",
  ] as ComponentCategory[]) {
    if (byCategory(reqCat).length === 0) {
      missingEssentialCategories.push(reqCat);
    }
  }
  if (cpu && !cpu.hasIntegratedGraphics && !gpu) {
    missingEssentialCategories.push("GPU");
  }
  if (cpu && !cpu.includesCooler && !cooler) {
    missingEssentialCategories.push("COOLER");
  }

  const totalPriceVnd = activeParts.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const errors = issues.filter((i) => i.severity === "ERROR");
  const warnings = issues.filter((i) => i.severity === "WARNING");

  return {
    isCompatible: errors.length === 0,
    isCompleteBuild:
      missingEssentialCategories.length === 0 && errors.length === 0,
    missingEssentialCategories,
    issues,
    errors,
    warnings,
    metrics: {
      totalPriceVnd,
      cpuTdpW,
      gpuTdpW,
      otherComponentsW,
      estimatedPowerW,
      recommendedPsuW,
      selectedPsuW,
      psuHeadroomPercent,
      ramModulesUsed,
      ramSlotsAvailable: mb ? Number(mb.ramSlots) : null,
      totalRamGb,
      m2Used,
      m2Available: mb ? Number(mb.m2Slots) : null,
      sataUsed,
      sataAvailable: mb ? Number(mb.sataPorts) : null,
    },
  };
}

/**
 * Checks whether a candidate component is compatible with the user's current partial PC selection.
 * Used for automatic filtering ("Tự lọc linh kiện tương thích") in Smart PC Builder.
 */
export function isCandidateCompatibleWithSelection(
  candidate: BuilderPartInput,
  currentSelection: BuilderPartInput[]
): { compatible: boolean; blockingIssues: CompatibilityIssue[] } {
  const withoutSameSingleSlot =
    candidate.category === "STORAGE" || candidate.category === "RAM"
      ? currentSelection.filter((p) => p.category !== candidate.category)
      : currentSelection.filter((p) => p.category !== candidate.category);

  const baselineReport = evaluateBuildCompatibility(withoutSameSingleSlot);
  const baselineErrorCodes = new Set(
    baselineReport.errors.map((e) => `${e.code}:${e.message}`)
  );

  const nextReport = evaluateBuildCompatibility([
    ...withoutSameSingleSlot,
    { ...candidate, quantity: candidate.quantity || 1 },
  ]);

  const blockingIssues = nextReport.errors.filter(
    (err) =>
      err.involvedCategories.includes(candidate.category) &&
      !baselineErrorCodes.has(`${err.code}:${err.message}`) &&
      // Don't hide an F-series CPU before the user has even picked a GPU!
      err.code !== "CPU_NO_IGPU_REQUIRES_DISCRETE_GPU"
  );

  return {
    compatible: blockingIssues.length === 0,
    blockingIssues,
  };
}
