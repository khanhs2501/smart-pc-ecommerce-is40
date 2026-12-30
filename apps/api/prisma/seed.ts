import bcrypt from "bcryptjs";
import {
  ComponentCategory,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PrismaClient,
  SerialStatus,
  StockMovementType,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
  WarrantyStatus,
} from "@prisma/client";
import { extractNormalizedSpecRows } from "../src/services/catalog.service";

const prisma = new PrismaClient();

interface SeedVariantDef {
  sku: string;
  variantName: string;
  price: number;
  compareAtPrice?: number;
  warrantyMonths: number;
  serialPrefix: string;
  initialStockCount: number;
  specs: Record<string, unknown>;
}

interface SeedProductDef {
  category: ComponentCategory;
  name: string;
  slug: string;
  brand: string;
  shortDesc: string;
  description: string;
  variants: SeedVariantDef[];
}

const CATALOG_DATA: SeedProductDef[] = [
  // =========================================================================
  // 1. CPU (Intel LGA1700, AMD AM4, AMD AM5)
  // =========================================================================
  {
    category: ComponentCategory.CPU,
    name: "Intel Core i3-12100F",
    slug: "intel-core-i3-12100f",
    brand: "Intel",
    shortDesc: "4 nhân 8 luồng, xung boost 4.3GHz, LGA1700 (Không kèm iGPU)",
    description:
      "Vi xử lý quốc dân cho cấu hình gaming phổ thông 10-14 triệu, hỗ trợ cả RAM DDR4 lẫn DDR5 trên socket LGA1700.",
    variants: [
      {
        sku: "CPU-INT-12100F-BOX",
        variantName: "Box Chính Hãng (Kèm tản zin Intel)",
        price: 2190000,
        compareAtPrice: 2490000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU12100F",
        initialStockCount: 8,
        specs: {
          socket: "LGA1700",
          generation: "Intel Core Gen 12",
          cores: 4,
          threads: 8,
          baseClockGhz: 3.3,
          boostClockGhz: 4.3,
          tdpW: 58,
          supportedRamTypes: ["DDR4", "DDR5"],
          includesCooler: true,
          hasIntegratedGraphics: false,
        },
      },
    ],
  },
  {
    category: ComponentCategory.CPU,
    name: "Intel Core i5-12400F",
    slug: "intel-core-i5-12400f",
    brand: "Intel",
    shortDesc: "6 nhân 12 luồng, xung boost 4.4GHz, hiệu năng/giá xuất sắc",
    description:
      "Vi xử lý 6 nhân P-Core tối ưu cho Gaming Full HD/2K và đồ họa tầm trung, tương thích Mainboard H610/B760/Z790.",
    variants: [
      {
        sku: "CPU-INT-12400F-BOX",
        variantName: "Box Chính Hãng (Kèm tản zin)",
        price: 3090000,
        compareAtPrice: 3490000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU12400F",
        initialStockCount: 10,
        specs: {
          socket: "LGA1700",
          generation: "Intel Core Gen 12",
          cores: 6,
          threads: 12,
          baseClockGhz: 2.5,
          boostClockGhz: 4.4,
          tdpW: 65,
          supportedRamTypes: ["DDR4", "DDR5"],
          includesCooler: true,
          hasIntegratedGraphics: false,
        },
      },
      {
        sku: "CPU-INT-12400-IGPU",
        variantName: "Bản i5-12400 (Có iGPU UHD 730 - Phù hợp Văn phòng/Đồ họa)",
        price: 3690000,
        compareAtPrice: 3990000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU12400G",
        initialStockCount: 7,
        specs: {
          socket: "LGA1700",
          generation: "Intel Core Gen 12",
          cores: 6,
          threads: 12,
          baseClockGhz: 2.5,
          boostClockGhz: 4.4,
          tdpW: 65,
          supportedRamTypes: ["DDR4", "DDR5"],
          includesCooler: true,
          hasIntegratedGraphics: true,
        },
      },
    ],
  },
  {
    category: ComponentCategory.CPU,
    name: "Intel Core i5-14600K",
    slug: "intel-core-i5-14600k",
    brand: "Intel",
    shortDesc: "14 nhân 20 luồng, 5.3GHz, UHD 770 (Cần tản nhiệt rời)",
    description:
      "CPU đa dụng mạnh mẽ cho Gaming 2K/4K, Premiere, After Effects và lập trình nặng. Không kèm tản nhiệt hộp.",
    variants: [
      {
        sku: "CPU-INT-14600K-BOX",
        variantName: "Box Chính Hãng (Không kèm tản nhiệt)",
        price: 7390000,
        compareAtPrice: 7990000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU14600K",
        initialStockCount: 7,
        specs: {
          socket: "LGA1700",
          generation: "Intel Core Gen 14",
          cores: 14,
          threads: 20,
          baseClockGhz: 3.5,
          boostClockGhz: 5.3,
          tdpW: 181,
          supportedRamTypes: ["DDR4", "DDR5"],
          includesCooler: false,
          hasIntegratedGraphics: true,
        },
      },
    ],
  },
  {
    category: ComponentCategory.CPU,
    name: "AMD Ryzen 5 5600G",
    slug: "amd-ryzen-5-5600g",
    brand: "AMD",
    shortDesc: "6 nhân 12 luồng, tích hợp Radeon Vega 7 mạnh mẽ cho PC Văn phòng",
    description:
      "APU Socket AM4 tích hợp đồ họa Radeon Vega 7 không cần VGA rời, tiết kiệm ngân sách cho văn phòng và sinh viên.",
    variants: [
      {
        sku: "CPU-AMD-5600G-BOX",
        variantName: "Box Chính Hãng (Kèm tản Wraith Stealth)",
        price: 3150000,
        compareAtPrice: 3450000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU5600G",
        initialStockCount: 8,
        specs: {
          socket: "AM4",
          generation: "AMD Ryzen 5000",
          cores: 6,
          threads: 12,
          baseClockGhz: 3.9,
          boostClockGhz: 4.4,
          tdpW: 65,
          supportedRamTypes: ["DDR4"],
          includesCooler: true,
          hasIntegratedGraphics: true,
        },
      },
    ],
  },
  {
    category: ComponentCategory.CPU,
    name: "AMD Ryzen 5 7600",
    slug: "amd-ryzen-5-7600",
    brand: "AMD",
    shortDesc: "6 nhân 12 luồng Zen 4, 5.1GHz, Socket AM5 (Chỉ hỗ trợ DDR5)",
    description:
      "Vi xử lý kiến trúc Zen 4 mới nhất trên nền tảng AM5, hỗ trợ chuẩn RAM DDR5 tốc độ cao và PCIe 5.0.",
    variants: [
      {
        sku: "CPU-AMD-7600-BOX",
        variantName: "Box Chính Hãng (Kèm tản Wraith Stealth)",
        price: 4890000,
        compareAtPrice: 5290000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU7600",
        initialStockCount: 7,
        specs: {
          socket: "AM5",
          generation: "AMD Ryzen 7000",
          cores: 6,
          threads: 12,
          baseClockGhz: 3.8,
          boostClockGhz: 5.1,
          tdpW: 65,
          supportedRamTypes: ["DDR5"],
          includesCooler: true,
          hasIntegratedGraphics: true,
        },
      },
    ],
  },
  {
    category: ComponentCategory.CPU,
    name: "AMD Ryzen 7 7800X3D",
    slug: "amd-ryzen-7-7800x3d",
    brand: "AMD",
    shortDesc: "8 nhân 16 luồng 3D V-Cache 96MB L3, Vua CPU Gaming AM5",
    description:
      "CPU Gaming đỉnh cao với công nghệ 3D V-Cache thế hệ 2, yêu cầu Mainboard AM5, RAM DDR5 và tản nhiệt rời.",
    variants: [
      {
        sku: "CPU-AMD-7800X3D-BOX",
        variantName: "Box Chính Hãng (Không kèm tản nhiệt)",
        price: 10490000,
        compareAtPrice: 11290000,
        warrantyMonths: 36,
        serialPrefix: "SN-CPU7800X3D",
        initialStockCount: 5,
        specs: {
          socket: "AM5",
          generation: "AMD Ryzen 7000",
          cores: 8,
          threads: 16,
          baseClockGhz: 4.2,
          boostClockGhz: 5.0,
          tdpW: 120,
          supportedRamTypes: ["DDR5"],
          includesCooler: false,
          hasIntegratedGraphics: true,
        },
      },
    ],
  },

  // =========================================================================
  // 2. MAINBOARD (LGA1700 DDR4/DDR5, AM4 DDR4, AM5 DDR5; ATX / mATX / ITX)
  // =========================================================================
  {
    category: ComponentCategory.MAINBOARD,
    name: "ASUS PRIME H610M-K D4",
    slug: "asus-prime-h610m-k-d4",
    brand: "ASUS",
    shortDesc: "Socket LGA1700, mATX, 2 khe DDR4 tối đa 64GB, 1 khe M.2 NVMe",
    description:
      "Bo mạch chủ phổ thông chuẩn mATX cho Intel Gen 12/13/14, tối ưu chi phí với 2 khe RAM DDR4.",
    variants: [
      {
        sku: "MB-ASUS-H610MK-D4",
        variantName: "mATX / DDR4 / 2 Khe RAM",
        price: 1890000,
        compareAtPrice: 2090000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBH610D4",
        initialStockCount: 8,
        specs: {
          socket: "LGA1700",
          chipset: "H610",
          formFactor: "mATX",
          ramType: "DDR4",
          ramSlots: 2,
          maxRamGb: 64,
          maxRamBusMhz: 3200,
          m2Slots: 1,
          sataPorts: 4,
          supportedGenerations: ["Intel Core Gen 12", "Intel Core Gen 13"],
          biosNote: "Cần BIOS mới từ 2024 nếu lắp CPU Intel Gen 14.",
        },
      },
    ],
  },
  {
    category: ComponentCategory.MAINBOARD,
    name: "MSI PRO B760M-A WIFI",
    slug: "msi-pro-b760m-a-wifi",
    brand: "MSI",
    shortDesc: "LGA1700, mATX, 4 khe RAM, 2 khe M.2 Gen4, Tản VRM lớn (Có bản DDR4 & DDR5)",
    description:
      "Dòng bo mạch chủ tầm trung bán chạy nhất cho Intel Core i5, có 2 phiên bản SKU riêng biệt dùng RAM DDR4 hoặc DDR5.",
    variants: [
      {
        sku: "MB-MSI-B760MA-D4",
        variantName: "Bản DDR4 (mATX / 4 khe DDR4 / Wi-Fi 6E)",
        price: 3390000,
        compareAtPrice: 3690000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBB760D4",
        initialStockCount: 8,
        specs: {
          socket: "LGA1700",
          chipset: "B760",
          formFactor: "mATX",
          ramType: "DDR4",
          ramSlots: 4,
          maxRamGb: 128,
          maxRamBusMhz: 5333,
          m2Slots: 2,
          sataPorts: 4,
          supportedGenerations: [
            "Intel Core Gen 12",
            "Intel Core Gen 13",
            "Intel Core Gen 14",
          ],
        },
      },
      {
        sku: "MB-MSI-B760MA-D5",
        variantName: "Bản DDR5 (mATX / 4 khe DDR5 / Wi-Fi 6E)",
        price: 3790000,
        compareAtPrice: 4090000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBB760D5",
        initialStockCount: 8,
        specs: {
          socket: "LGA1700",
          chipset: "B760",
          formFactor: "mATX",
          ramType: "DDR5",
          ramSlots: 4,
          maxRamGb: 192,
          maxRamBusMhz: 6800,
          m2Slots: 2,
          sataPorts: 4,
          supportedGenerations: [
            "Intel Core Gen 12",
            "Intel Core Gen 13",
            "Intel Core Gen 14",
          ],
        },
      },
    ],
  },
  {
    category: ComponentCategory.MAINBOARD,
    name: "GIGABYTE Z790 AORUS ELITE AX",
    slug: "gigabyte-z790-aorus-elite-ax",
    brand: "GIGABYTE",
    shortDesc: "LGA1700, Chuẩn ATX lớn, 4 khe DDR5 7600MHz, 4 khe M.2 NVMe",
    description:
      "Bo mạch chủ cao cấp kích thước chuẩn ATX (yêu cầu vỏ Case hỗ trợ ATX), VRM 16+1+2 phase kéo tốt i5-14600K/i7/i9.",
    variants: [
      {
        sku: "MB-GIGA-Z790-ATX-D5",
        variantName: "ATX / DDR5 / 4 Khe M.2 / Wi-Fi 6E",
        price: 6690000,
        compareAtPrice: 7190000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBZ790ATX",
        initialStockCount: 6,
        specs: {
          socket: "LGA1700",
          chipset: "Z790",
          formFactor: "ATX",
          ramType: "DDR5",
          ramSlots: 4,
          maxRamGb: 192,
          maxRamBusMhz: 7600,
          m2Slots: 4,
          sataPorts: 6,
          supportedGenerations: [
            "Intel Core Gen 12",
            "Intel Core Gen 13",
            "Intel Core Gen 14",
          ],
        },
      },
    ],
  },
  {
    category: ComponentCategory.MAINBOARD,
    name: "MSI B450M-A PRO MAX II",
    slug: "msi-b450m-a-pro-max-ii",
    brand: "MSI",
    shortDesc: "Socket AM4, mATX, 2 khe DDR4, 1 khe M.2 NVMe",
    description:
      "Bo mạch chủ tiết kiệm cho AMD Ryzen 5000 series (5600G/5600) trên nền tảng AM4 DDR4.",
    variants: [
      {
        sku: "MB-MSI-B450M-AM4",
        variantName: "mATX / Socket AM4 / DDR4",
        price: 1650000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBB450AM4",
        initialStockCount: 7,
        specs: {
          socket: "AM4",
          chipset: "B450",
          formFactor: "mATX",
          ramType: "DDR4",
          ramSlots: 2,
          maxRamGb: 64,
          maxRamBusMhz: 3600,
          m2Slots: 1,
          sataPorts: 4,
          supportedGenerations: ["AMD Ryzen 5000"],
        },
      },
    ],
  },
  {
    category: ComponentCategory.MAINBOARD,
    name: "GIGABYTE B650M GAMING X AX",
    slug: "gigabyte-b650m-gaming-x-ax",
    brand: "GIGABYTE",
    shortDesc: "Socket AM5, mATX, 4 khe DDR5 6400MHz, 2 khe M.2 PCIe 4.0",
    description:
      "Bo mạch chủ chuẩn mATX lý tưởng cho AMD Ryzen 7000/9000 series với 4 khe RAM DDR5 và Wi-Fi 6E.",
    variants: [
      {
        sku: "MB-GIGA-B650M-AM5",
        variantName: "mATX / Socket AM5 / DDR5",
        price: 4190000,
        compareAtPrice: 4490000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBB650AM5",
        initialStockCount: 8,
        specs: {
          socket: "AM5",
          chipset: "B650",
          formFactor: "mATX",
          ramType: "DDR5",
          ramSlots: 4,
          maxRamGb: 192,
          maxRamBusMhz: 6400,
          m2Slots: 2,
          sataPorts: 4,
          supportedGenerations: ["AMD Ryzen 7000"],
        },
      },
    ],
  },
  {
    category: ComponentCategory.MAINBOARD,
    name: "ASUS ROG STRIX B650E-I GAMING WIFI",
    slug: "asus-rog-strix-b650e-i-gaming-wifi",
    brand: "ASUS",
    shortDesc: "Socket AM5, Mini-ITX siêu nhỏ gọn, 2 khe DDR5, 2 khe M.2",
    description:
      "Bo mạch chủ Mini-ITX cao cấp cho dàn SFF nhỏ gọn dùng Ryzen 7000.",
    variants: [
      {
        sku: "MB-ASUS-B650EI-ITX",
        variantName: "Mini-ITX / Socket AM5 / DDR5",
        price: 7290000,
        warrantyMonths: 36,
        serialPrefix: "SN-MBB650ITX",
        initialStockCount: 4,
        specs: {
          socket: "AM5",
          chipset: "B650E",
          formFactor: "ITX",
          ramType: "DDR5",
          ramSlots: 2,
          maxRamGb: 96,
          maxRamBusMhz: 6400,
          m2Slots: 2,
          sataPorts: 2,
          supportedGenerations: ["AMD Ryzen 7000"],
        },
      },
    ],
  },

  // =========================================================================
  // 3. RAM (Multi-Variant SKU Showcase: Capacity, Bus Speed & Color!)
  // =========================================================================
  {
    category: ComponentCategory.RAM,
    name: "Corsair Vengeance LPX DDR4",
    slug: "corsair-vengeance-lpx-ddr4",
    brand: "Corsair",
    shortDesc: "Tản nhôm Low-Profile siêu bền, chuẩn DDR4 3200MHz/3600MHz",
    description:
      "Dòng RAM DDR4 ổn định hàng đầu với nhiều biến thể dung lượng 16GB/32GB và cấu hình 2 thanh hoặc 4 thanh.",
    variants: [
      {
        sku: "RAM-COR-D4-16G-3200-BLK",
        variantName: "16GB (2x8GB) DDR4 3200MHz Black",
        price: 1050000,
        compareAtPrice: 1190000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD416",
        initialStockCount: 12,
        specs: {
          ramType: "DDR4",
          capacityGb: 16,
          modules: 2,
          busMhz: 3200,
          casLatency: "CL16",
          color: "Black",
        },
      },
      {
        sku: "RAM-COR-D4-32G-3600-BLK",
        variantName: "32GB (2x16GB) DDR4 3600MHz Black",
        price: 1890000,
        compareAtPrice: 2090000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD432",
        initialStockCount: 9,
        specs: {
          ramType: "DDR4",
          capacityGb: 32,
          modules: 2,
          busMhz: 3600,
          casLatency: "CL18",
          color: "Black",
        },
      },
      {
        sku: "RAM-COR-D4-64G-4X16-3600",
        variantName: "64GB (4x16GB - Kit 4 Thanh) DDR4 3600MHz Black",
        price: 3690000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD464Q",
        initialStockCount: 4,
        specs: {
          ramType: "DDR4",
          capacityGb: 64,
          modules: 4,
          busMhz: 3600,
          casLatency: "CL18",
          color: "Black",
        },
      },
    ],
  },
  {
    category: ComponentCategory.RAM,
    name: "Kingston FURY Beast RGB DDR5",
    slug: "kingston-fury-beast-rgb-ddr5",
    brand: "Kingston",
    shortDesc: "Chuẩn DDR5 hiệu năng cao hỗ trợ Intel XMP 3.0 & AMD EXPO (Đa biến thể SKU)",
    description:
      "Minh họa chuẩn nghiệp vụ biến thể SKU: Cùng dòng Kingston FURY Beast DDR5 nhưng khác dung lượng (16GB/32GB), tốc độ Bus (5600MHz/6000MHz/7200MHz) và màu sắc (Đen/Trắng).",
    variants: [
      {
        sku: "RAM-KST-D5-16G-5600-BLK",
        variantName: "16GB (2x8GB) DDR5 5600MHz Black",
        price: 1690000,
        compareAtPrice: 1850000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD516B",
        initialStockCount: 10,
        specs: {
          ramType: "DDR5",
          capacityGb: 16,
          modules: 2,
          busMhz: 5600,
          casLatency: "CL40",
          color: "Black",
        },
      },
      {
        sku: "RAM-KST-D5-32G-6000-BLK",
        variantName: "32GB (2x16GB) DDR5 6000MHz RGB Black",
        price: 2890000,
        compareAtPrice: 3190000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD532B",
        initialStockCount: 10,
        specs: {
          ramType: "DDR5",
          capacityGb: 32,
          modules: 2,
          busMhz: 6000,
          casLatency: "CL30",
          color: "Black",
        },
      },
      {
        sku: "RAM-KST-D5-32G-6000-WHT",
        variantName: "32GB (2x16GB) DDR5 6000MHz RGB White",
        price: 2990000,
        compareAtPrice: 3290000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD532W",
        initialStockCount: 8,
        specs: {
          ramType: "DDR5",
          capacityGb: 32,
          modules: 2,
          busMhz: 6000,
          casLatency: "CL30",
          color: "White",
        },
      },
      {
        sku: "RAM-KST-D5-32G-7200-BLK",
        variantName: "32GB (2x16GB) DDR5 7200MHz XMP Extreme",
        price: 3590000,
        warrantyMonths: 36,
        serialPrefix: "SN-RAMD572",
        initialStockCount: 5,
        specs: {
          ramType: "DDR5",
          capacityGb: 32,
          modules: 2,
          busMhz: 7200,
          casLatency: "CL34",
          color: "Black",
        },
      },
    ],
  },

  // =========================================================================
  // 4. GPU / VGA (From 200mm dual-fan to 336mm triple-fan flagship + 1 OOS SKU!)
  // =========================================================================
  {
    category: ComponentCategory.GPU,
    name: "ASRock Radeon RX 6600 Challenger D 8GB",
    slug: "asrock-radeon-rx-6600-challenger-8gb",
    brand: "ASRock",
    shortDesc: "8GB GDDR6, TDP 132W, dài 269mm, ông vua Gaming 1080p giá mềm",
    description:
      "Card đồ họa tầm giá 5 triệu tối ưu nhất cho cấu hình PC Gaming 13-16 triệu.",
    variants: [
      {
        sku: "VGA-ASR-RX6600-8G",
        variantName: "8GB GDDR6 Dual Fan (269mm)",
        price: 5190000,
        compareAtPrice: 5590000,
        warrantyMonths: 36,
        serialPrefix: "SN-VGARX6600",
        initialStockCount: 8,
        specs: {
          chipset: "Radeon RX 6600",
          vramGb: 8,
          tdpW: 132,
          recommendedPsuW: 500,
          lengthMm: 269,
          powerConnector: "8-PIN",
        },
      },
    ],
  },
  {
    category: ComponentCategory.GPU,
    name: "ASUS Dual GeForce RTX 4060 OC 8GB",
    slug: "asus-dual-geforce-rtx-4060-oc-8gb",
    brand: "ASUS",
    shortDesc: "8GB GDDR6, DLSS 3, NVENC làm đồ họa mượt, dài chỉ 227mm, TDP 115W",
    description:
      "Card đồ họa quốc dân cho cấu hình Gaming + Đồ họa tầm 18-22 triệu, cực mát và gọn (lắp vừa cả Case ITX).",
    variants: [
      {
        sku: "VGA-ASUS-RTX4060-O8G-BLK",
        variantName: "OC Edition 8GB Black (227mm)",
        price: 7690000,
        compareAtPrice: 8190000,
        warrantyMonths: 36,
        serialPrefix: "SN-VGAR4060B",
        initialStockCount: 9,
        specs: {
          chipset: "GeForce RTX 4060",
          vramGb: 8,
          tdpW: 115,
          recommendedPsuW: 550,
          lengthMm: 227,
          powerConnector: "8-PIN",
        },
      },
      {
        sku: "VGA-ASUS-RTX4060-O8G-WHT",
        variantName: "OC Edition 8GB White (227mm)",
        price: 7890000,
        compareAtPrice: 8390000,
        warrantyMonths: 36,
        serialPrefix: "SN-VGAR4060W",
        initialStockCount: 6,
        specs: {
          chipset: "GeForce RTX 4060",
          vramGb: 8,
          tdpW: 115,
          recommendedPsuW: 550,
          lengthMm: 227,
          powerConnector: "8-PIN",
        },
      },
      {
        sku: "VGA-ASUS-RTX4060TI-OOS",
        variantName: "RTX 4060 Ti 16GB ProArt (Tạm hết hàng SN - Test Case OOS)",
        price: 12490000,
        warrantyMonths: 36,
        serialPrefix: "SN-VGAR4060TI",
        initialStockCount: 0, // Intentionally 0 Serial Numbers for Out-of-Stock Testing!
        specs: {
          chipset: "GeForce RTX 4060 Ti",
          vramGb: 16,
          tdpW: 165,
          recommendedPsuW: 600,
          lengthMm: 300,
          powerConnector: "8-PIN",
        },
      },
    ],
  },
  {
    category: ComponentCategory.GPU,
    name: "MSI GeForce RTX 4070 SUPER 12G GAMING X SLIM",
    slug: "msi-rtx-4070-super-12g-gaming-x-slim",
    brand: "MSI",
    shortDesc: "12GB GDDR6X, TDP 220W, cổng 12VHPWR, dài 307mm, Chiến max 2K & AI",
    description:
      "Hiệu năng vượt trội cho Gaming 2K Ultra, Blender 3D và chạy mô hình AI cục bộ. Sử dụng cổng cấp nguồn 12VHPWR.",
    variants: [
      {
        sku: "VGA-MSI-RTX4070S-12G",
        variantName: "Gaming X Slim 12GB (307mm / 12VHPWR)",
        price: 16490000,
        compareAtPrice: 17500000,
        warrantyMonths: 36,
        serialPrefix: "SN-VGAR4070S",
        initialStockCount: 6,
        specs: {
          chipset: "GeForce RTX 4070 SUPER",
          vramGb: 12,
          tdpW: 220,
          recommendedPsuW: 650,
          lengthMm: 307,
          powerConnector: "12VHPWR",
        },
      },
    ],
  },
  {
    category: ComponentCategory.GPU,
    name: "ASUS ROG Strix GeForce RTX 4080 SUPER 16GB OC",
    slug: "asus-rog-strix-rtx-4080-super-16gb",
    brand: "ASUS",
    shortDesc: "16GB GDDR6X, TDP 320W, thân card khổng lồ dài 358mm (Cần Case lớn & PSU >= 850W)",
    description:
      "Flagship 4K Gaming & AI Workstation. Dài 358mm — sẽ gây cảnh báo lỗi nếu lắp vào Case nhỏ dưới 360mm hoặc nguồn yếu!",
    variants: [
      {
        sku: "VGA-ASUS-ROG-RTX4080S",
        variantName: "ROG Strix OC 16GB (Dài 358mm / TDP 320W)",
        price: 31990000,
        warrantyMonths: 36,
        serialPrefix: "SN-VGAR4080S",
        initialStockCount: 4,
        specs: {
          chipset: "GeForce RTX 4080 SUPER",
          vramGb: 16,
          tdpW: 320,
          recommendedPsuW: 850,
          lengthMm: 358,
          powerConnector: "12VHPWR",
        },
      },
    ],
  },

  // =========================================================================
  // 5. STORAGE (M.2 NVMe & 2.5" SATA)
  // =========================================================================
  {
    category: ComponentCategory.STORAGE,
    name: "Samsung 990 EVO PCIe 4.0 M.2 NVMe",
    slug: "samsung-990-evo-nvme",
    brand: "Samsung",
    shortDesc: "SSD M.2 NVMe Gen4 tốc độ đọc 5000MB/s, độ bền chuẩn Samsung",
    description:
      "Ổ cứng SSD M.2 NVMe tốc độ cao với 2 biến thể SKU 500GB và 1TB.",
    variants: [
      {
        sku: "SSD-SAM-990EVO-500G",
        variantName: "500GB M.2 2280 PCIe 4.0 NVMe",
        price: 1190000,
        warrantyMonths: 60,
        serialPrefix: "SN-SSD990E500",
        initialStockCount: 10,
        specs: {
          interface: "M2_NVME",
          capacityGb: 500,
          formFactor: "M.2 2280",
          readMbPs: 5000,
          writeMbPs: 4200,
        },
      },
      {
        sku: "SSD-SAM-990EVO-1TB",
        variantName: "1TB M.2 2280 PCIe 4.0 NVMe",
        price: 1990000,
        compareAtPrice: 2250000,
        warrantyMonths: 60,
        serialPrefix: "SN-SSD990E1T",
        initialStockCount: 12,
        specs: {
          interface: "M2_NVME",
          capacityGb: 1000,
          formFactor: "M.2 2280",
          readMbPs: 5000,
          writeMbPs: 4200,
        },
      },
    ],
  },
  {
    category: ComponentCategory.STORAGE,
    name: "Crucial BX500 2.5-inch SATA III SSD",
    slug: "crucial-bx500-sata-ssd",
    brand: "Crucial",
    shortDesc: "Ổ cứng SSD chuẩn 2.5-inch cắm cổng SATA III mở rộng lưu trữ",
    description:
      "Ổ lưu trữ phụ dùng cổng SATA III, không chiếm khe M.2 trên bo mạch chủ.",
    variants: [
      {
        sku: "SSD-CRU-BX500-1TB-SATA",
        variantName: "1TB 2.5-inch SATA III",
        price: 1490000,
        warrantyMonths: 36,
        serialPrefix: "SN-SSDBX1T",
        initialStockCount: 8,
        specs: {
          interface: "SATA",
          capacityGb: 1000,
          formFactor: "2.5-inch",
          readMbPs: 540,
          writeMbPs: 500,
        },
      },
    ],
  },

  // =========================================================================
  // 6. PSU (450W, 650W, 750W ATX 3.0 12VHPWR, 850W ATX 3.0, 750W SFX)
  // =========================================================================
  {
    category: ComponentCategory.PSU,
    name: "Corsair CX Series 80 Plus Bronze",
    slug: "corsair-cx-series-bronze",
    brand: "Corsair",
    shortDesc: "Nguồn công suất thực chuẩn 80 Plus Bronze bền bỉ (550W / 650W)",
    description:
      "Nguồn máy tính chuẩn ATX phổ thông với 2 biến thể công suất 550W và 650W.",
    variants: [
      {
        sku: "PSU-COR-CX550-550W",
        variantName: "CX550 - 550W 80 Plus Bronze ATX",
        price: 1250000,
        warrantyMonths: 36,
        serialPrefix: "SN-PSUCX550",
        initialStockCount: 10,
        specs: {
          wattageW: 550,
          efficiency: "80 Plus Bronze",
          modular: "Non-Modular",
          formFactor: "ATX",
          has12vhpwr: false,
        },
      },
      {
        sku: "PSU-COR-CX650-650W",
        variantName: "CX650 - 650W 80 Plus Bronze ATX",
        price: 1490000,
        warrantyMonths: 36,
        serialPrefix: "SN-PSUCX650",
        initialStockCount: 10,
        specs: {
          wattageW: 650,
          efficiency: "80 Plus Bronze",
          modular: "Non-Modular",
          formFactor: "ATX",
          has12vhpwr: false,
        },
      },
    ],
  },
  {
    category: ComponentCategory.PSU,
    name: "MSI MAG A750GL / A850GL PCIE5 80 Plus Gold",
    slug: "msi-mag-gl-pcie5-gold",
    brand: "MSI",
    shortDesc: "Chuẩn ATX 3.0 & PCIe 5.0 có sẵn dây 12VHPWR nguyên bản, Full Modular",
    description:
      "Nguồn cao cấp chuẩn ATX 3.0 chịu tải đột biến gấp đôi, trang bị cáp 12VHPWR cho RTX 4070 Super / 4080 Super.",
    variants: [
      {
        sku: "PSU-MSI-A750GL-750W",
        variantName: "750W 80 Plus Gold Full Modular (Có 12VHPWR)",
        price: 2390000,
        warrantyMonths: 84,
        serialPrefix: "SN-PSUA750GL",
        initialStockCount: 8,
        specs: {
          wattageW: 750,
          efficiency: "80 Plus Gold",
          modular: "Full-Modular",
          formFactor: "ATX",
          has12vhpwr: true,
        },
      },
      {
        sku: "PSU-MSI-A850GL-850W",
        variantName: "850W 80 Plus Gold Full Modular (Có 12VHPWR)",
        price: 2890000,
        warrantyMonths: 84,
        serialPrefix: "SN-PSUA850GL",
        initialStockCount: 6,
        specs: {
          wattageW: 850,
          efficiency: "80 Plus Gold",
          modular: "Full-Modular",
          formFactor: "ATX",
          has12vhpwr: true,
        },
      },
    ],
  },
  {
    category: ComponentCategory.PSU,
    name: "Cooler Master V750 SFX Gold ATX 3.0",
    slug: "cooler-master-v750-sfx-gold",
    brand: "Cooler Master",
    shortDesc: "Nguồn chuẩn SFX siêu gọn chuyên dụng cho vỏ Case Mini-ITX",
    description:
      "Nguồn kích thước SFX 750W 80 Plus Gold kèm cáp 12VHPWR cho dàn máy ITX nhỏ gọn.",
    variants: [
      {
        sku: "PSU-CM-V750-SFX",
        variantName: "750W SFX 80 Plus Gold (Chuẩn SFX cho Case ITX)",
        price: 3190000,
        warrantyMonths: 120,
        serialPrefix: "SN-PSUSFX750",
        initialStockCount: 5,
        specs: {
          wattageW: 750,
          efficiency: "80 Plus Gold",
          modular: "Full-Modular",
          formFactor: "SFX",
          has12vhpwr: true,
        },
      },
    ],
  },

  // =========================================================================
  // 7. CASE (ITX SFF, mATX Compact, ATX Mid-Tower Spacious)
  // =========================================================================
  {
    category: ComponentCategory.CASE,
    name: "Cooler Master NR200P Mini-ITX",
    slug: "cooler-master-nr200p-itx",
    brand: "Cooler Master",
    shortDesc: "Chỉ hỗ trợ Mainboard ITX & Nguồn SFX, VGA tối đa 330mm, Tản khí <= 155mm",
    description:
      "Vỏ Case SFF nổi tiếng: Rất tuyệt để kiểm thử ràng buộc kích thước (sẽ báo lỗi nếu lắp Main ATX/mATX, Nguồn ATX hoặc Tản khí cao > 155mm!).",
    variants: [
      {
        sku: "CASE-CM-NR200P-ITX",
        variantName: "Mini-ITX Black (Tản tối đa 155mm / VGA 330mm / Nguồn SFX)",
        price: 1990000,
        warrantyMonths: 24,
        serialPrefix: "SN-CASENR200",
        initialStockCount: 5,
        specs: {
          supportedFormFactors: ["ITX"],
          maxGpuLengthMm: 330,
          maxCoolerHeightMm: 155,
          maxRadiatorMm: 240,
          supportedPsuFormFactors: ["SFX"],
        },
      },
    ],
  },
  {
    category: ComponentCategory.CASE,
    name: "Xigmatek Gaming X II 3F mATX",
    slug: "xigmatek-gaming-x-ii-matx",
    brand: "Xigmatek",
    shortDesc: "Hỗ trợ mATX/ITX (Không vừa ATX), VGA tối đa 320mm, Tản khí <= 160mm",
    description:
      "Vỏ Case kính cường lực 3 fan sẵn cho cấu hình phổ thông mATX. Giới hạn chiều dài VGA 320mm (không lắp vừa RTX 4080 Strix 358mm!).",
    variants: [
      {
        sku: "CASE-XIG-GX2-MATX",
        variantName: "mATX Black 3 Fan RGB (VGA <= 320mm / Tản <= 160mm)",
        price: 850000,
        warrantyMonths: 12,
        serialPrefix: "SN-CASEXIGM",
        initialStockCount: 12,
        specs: {
          supportedFormFactors: ["mATX", "ITX"],
          maxGpuLengthMm: 320,
          maxCoolerHeightMm: 160,
          maxRadiatorMm: 240,
          supportedPsuFormFactors: ["ATX"],
        },
      },
    ],
  },
  {
    category: ComponentCategory.CASE,
    name: "Corsair 4000D Airflow Mid-Tower ATX",
    slug: "corsair-4000d-airflow-atx",
    brand: "Corsair",
    shortDesc: "Hỗ trợ ATX / mATX / ITX, VGA dài tới 360mm, Tản khí cao 170mm, AIO 360mm",
    description:
      "Vỏ Case Mid-Tower thoáng khí chuẩn mực, chứa vừa mọi Mainboard ATX, tản tháp đôi 165mm và RTX 4080 Super dài 358mm.",
    variants: [
      {
        sku: "CASE-COR-4000D-BLK",
        variantName: "Mid-Tower ATX Black (VGA <= 360mm / Tản <= 170mm)",
        price: 2190000,
        warrantyMonths: 24,
        serialPrefix: "SN-CASE4000DB",
        initialStockCount: 8,
        specs: {
          supportedFormFactors: ["ATX", "mATX", "ITX"],
          maxGpuLengthMm: 360,
          maxCoolerHeightMm: 170,
          maxRadiatorMm: 360,
          supportedPsuFormFactors: ["ATX"],
        },
      },
      {
        sku: "CASE-COR-4000D-WHT",
        variantName: "Mid-Tower ATX White (VGA <= 360mm / Tản <= 170mm)",
        price: 2290000,
        warrantyMonths: 24,
        serialPrefix: "SN-CASE4000DW",
        initialStockCount: 6,
        specs: {
          supportedFormFactors: ["ATX", "mATX", "ITX"],
          maxGpuLengthMm: 360,
          maxCoolerHeightMm: 170,
          maxRadiatorMm: 360,
          supportedPsuFormFactors: ["ATX"],
        },
      },
    ],
  },

  // =========================================================================
  // 8. COOLER (154mm Compact Air, 165mm Tall Dual-Tower Air, 360mm AIO)
  // =========================================================================
  {
    category: ComponentCategory.COOLER,
    name: "Thermalright Assassin King 120 SE",
    slug: "thermalright-assassin-king-120-se",
    brand: "Thermalright",
    shortDesc: "Tản khí 5 ống đồng cao chỉ 148mm (lắp vừa hầu hết mọi Case), TDP 200W",
    description:
      "Tản nhiệt khí đơn tháp hiệu năng cao, hỗ trợ LGA1700, AM4 và AM5.",
    variants: [
      {
        sku: "COOL-TR-AK120SE",
        variantName: "Air Cooler 5 Heatpipes (Cao 148mm / LGA1700, AM4, AM5)",
        price: 490000,
        warrantyMonths: 12,
        serialPrefix: "SN-COOLAK120",
        initialStockCount: 12,
        specs: {
          coolerType: "AIR",
          supportedSockets: ["LGA1700", "AM4", "AM5"],
          heightMm: 148,
          radiatorSizeMm: 0,
          maxTdpW: 200,
        },
      },
    ],
  },
  {
    category: ComponentCategory.COOLER,
    name: "DeepCool Assassin IV Dual-Tower",
    slug: "deepcool-assassin-iv",
    brand: "DeepCool",
    shortDesc: "Tản khí tháp đôi khổng lồ cao 164mm (Sẽ cấn nắp Case nhỏ <= 160mm!), TDP 280W",
    description:
      "Siêu tản khí cao 164mm: Tương thích Case Corsair 4000D (170mm), nhưng sẽ kích hoạt cảnh báo lỗi trên Case mATX Xigmatek (160mm) và ITX NR200P (155mm)!",
    variants: [
      {
        sku: "COOL-DC-ASSASSIN4",
        variantName: "Dual-Tower Air (Cao 164mm / TDP 280W)",
        price: 2150000,
        warrantyMonths: 36,
        serialPrefix: "SN-COOLASN4",
        initialStockCount: 5,
        specs: {
          coolerType: "AIR",
          supportedSockets: ["LGA1700", "AM4", "AM5"],
          heightMm: 164,
          radiatorSizeMm: 0,
          maxTdpW: 280,
        },
      },
    ],
  },
  {
    category: ComponentCategory.COOLER,
    name: "Arctic Liquid Freezer III 360 ARGB",
    slug: "arctic-liquid-freezer-iii-360",
    brand: "Arctic",
    shortDesc: "Tản nhiệt nước AIO Radiator 360mm (Yêu cầu Case hỗ trợ Rad 360mm), TDP 320W",
    description:
      "Tản nước AIO 360mm đầu bảng cho i5-14600K và Ryzen 7 7800X3D.",
    variants: [
      {
        sku: "COOL-ARC-LF3-360",
        variantName: "AIO Liquid 360mm ARGB (LGA1700 / AM5)",
        price: 2890000,
        warrantyMonths: 72,
        serialPrefix: "SN-COOLLF360",
        initialStockCount: 6,
        specs: {
          coolerType: "AIO",
          supportedSockets: ["LGA1700", "AM4", "AM5"],
          heightMm: 68,
          radiatorSizeMm: 360,
          maxTdpW: 320,
        },
      },
    ],
  },
];

async function main() {
  console.log("🌱 Starting PCForge IS-40 database seed...");

  // Clean existing records in safe FK order
  await prisma.ticketMessage.deleteMany();
  await prisma.supportTicket.deleteMany();
  await prisma.warrantyRecord.deleteMany();
  await prisma.paymentTransaction.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.variantSpecification.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();

  // 1. Seed 4 RBAC Demo Accounts
  const passwordHash = await bcrypt.hash("Password@123", 10);

  const [adminUser, warehouseUser, supportUser, customerUser] =
    await Promise.all([
      prisma.user.create({
        data: {
          email: "admin@pcforge.vn",
          passwordHash,
          fullName: "Trần Quốc Bảo (Admin Hệ Thống)",
          phone: "0901000001",
          address: "Tòa nhà Khu Công Nghệ Cao, TP. Thủ Đức, TP.HCM",
          role: UserRole.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          email: "warehouse@pcforge.vn",
          passwordHash,
          fullName: "Lê Hoàng Nam (Kho & Kỹ Thuật Bảo Hành)",
          phone: "0901000002",
          address: "Kho Trung Tâm Linh Kiện Q.7, TP.HCM",
          role: UserRole.WAREHOUSE_TECH,
        },
      }),
      prisma.user.create({
        data: {
          email: "support@pcforge.vn",
          passwordHash,
          fullName: "Phạm Thu Hà (CSKH & Kinh Doanh)",
          phone: "0901000003",
          address: "Showroom Quận 10, TP.HCM",
          role: UserRole.SUPPORT_SALES,
        },
      }),
      prisma.user.create({
        data: {
          email: "khachhang@pcforge.vn",
          passwordHash,
          fullName: "Nguyễn Minh Quân",
          phone: "0988123456",
          address: "268 Lý Thường Kiệt, Phường 14, Quận 10, TP.HCM",
          role: UserRole.CUSTOMER,
        },
      }),
    ]);

  // 2. Seed 8 Hardware Categories
  const categoryDefs: Array<{
    code: ComponentCategory;
    name: string;
    slug: string;
    description: string;
    sortOrder: number;
  }> = [
    {
      code: ComponentCategory.CPU,
      name: "Vi xử lý (CPU)",
      slug: "cpu",
      description: "Bộ vi xử lý Intel Core & AMD Ryzen chính hãng",
      sortOrder: 1,
    },
    {
      code: ComponentCategory.MAINBOARD,
      name: "Bo mạch chủ (Mainboard)",
      slug: "mainboard",
      description: "Mainboard LGA1700, AM5, AM4 chuẩn ATX / mATX / Mini-ITX",
      sortOrder: 2,
    },
    {
      code: ComponentCategory.RAM,
      name: "Bộ nhớ trong (RAM)",
      slug: "ram",
      description: "RAM DDR4 & DDR5 đa dạng dung lượng, tốc độ Bus và màu sắc",
      sortOrder: 3,
    },
    {
      code: ComponentCategory.GPU,
      name: "Card đồ họa (VGA)",
      slug: "gpu",
      description: "VGA NVIDIA GeForce RTX & AMD Radeon cho Gaming và Đồ họa/AI",
      sortOrder: 4,
    },
    {
      code: ComponentCategory.STORAGE,
      name: "Ổ cứng (SSD / HDD)",
      slug: "storage",
      description: "SSD M.2 PCIe NVMe tốc độ cao và SSD SATA III",
      sortOrder: 5,
    },
    {
      code: ComponentCategory.PSU,
      name: "Nguồn máy tính (PSU)",
      slug: "psu",
      description: "Nguồn công suất thực 80 Plus Bronze / Gold ATX 3.0 & SFX",
      sortOrder: 6,
    },
    {
      code: ComponentCategory.CASE,
      name: "Vỏ máy tính (Case)",
      slug: "case",
      description: "Vỏ Case Mid-Tower ATX, Micro-ATX và Mini-ITX SFF",
      sortOrder: 7,
    },
    {
      code: ComponentCategory.COOLER,
      name: "Tản nhiệt CPU (Cooler)",
      slug: "cooler",
      description: "Tản nhiệt khí tháp đơn/đôi và tản nhiệt nước AIO 240/360mm",
      sortOrder: 8,
    },
  ];

  const categoryMap = new Map<ComponentCategory, string>();
  for (const cat of categoryDefs) {
    const created = await prisma.category.create({ data: cat });
    categoryMap.set(cat.code, created.id);
  }

  // 3. Seed Products, SKU Variants, Normalized Specifications, and Physical Serial Numbers
  const variantBySku = new Map<
    string,
    { id: string; sku: string; price: number; warrantyMonths: number; fullName: string }
  >();
  let totalSerialsCreated = 0;

  for (const pDef of CATALOG_DATA) {
    const product = await prisma.product.create({
      data: {
        categoryId: categoryMap.get(pDef.category)!,
        name: pDef.name,
        slug: pDef.slug,
        brand: pDef.brand,
        shortDesc: pDef.shortDesc,
        description: pDef.description,
      },
    });

    for (const vDef of pDef.variants) {
      const specRows = extractNormalizedSpecRows(vDef.specs);
      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: vDef.sku,
          variantName: vDef.variantName,
          price: vDef.price,
          compareAtPrice: vDef.compareAtPrice,
          warrantyMonths: vDef.warrantyMonths,
          specsJson: vDef.specs as Prisma.InputJsonValue,
          specAttributes: {
            create: specRows,
          },
        },
      });

      variantBySku.set(vDef.sku, {
        id: variant.id,
        sku: variant.sku,
        price: variant.price,
        warrantyMonths: variant.warrantyMonths,
        fullName: `${pDef.name} - ${vDef.variantName}`,
      });

      const costPrice = Math.round(vDef.price * 0.84);
      for (let i = 1; i <= vDef.initialStockCount; i++) {
        const sn = `${vDef.serialPrefix}-${String(i).padStart(4, "0")}`;
        const inv = await prisma.inventoryItem.create({
          data: {
            variantId: variant.id,
            serialNumber: sn,
            batchCode: "PO-202612-INIT",
            costPrice,
            status: SerialStatus.IN_STOCK,
            importedById: warehouseUser.id,
            notes: "Lô nhập kho khởi tạo hệ thống",
          },
        });
        await prisma.stockMovement.create({
          data: {
            inventoryItemId: inv.id,
            type: StockMovementType.INBOUND,
            referenceCode: "PO-202612-INIT",
            performedById: warehouseUser.id,
            note: `Nhập kho mới SN ${sn}`,
          },
        });
        totalSerialsCreated++;
      }
    }
  }

  // 4. Seed Sample Completed Order (#1) with Assigned Serial Numbers, Paid VNPay, Activated E-Warranty & Support Ticket!
  const completedBuildSkus = [
    "CPU-INT-12400F-BOX",
    "MB-MSI-B760MA-D4",
    "RAM-COR-D4-16G-3200-BLK",
    "VGA-ASUS-RTX4060-O8G-BLK",
    "SSD-SAM-990EVO-1TB",
    "PSU-COR-CX650-650W",
    "CASE-XIG-GX2-MATX",
  ];

  const completedVariants = completedBuildSkus.map((s) => variantBySku.get(s)!);
  const completedSubtotal = completedVariants.reduce((sum, v) => sum + v.price, 0);
  const completedDate = new Date(Date.now() - 12 * 24 * 60 * 60 * 1000); // 12 days ago

  const sampleOrder1 = await prisma.order.create({
    data: {
      orderCode: "ORD-20261218-1001",
      userId: customerUser.id,
      recipientName: customerUser.fullName,
      recipientPhone: customerUser.phone || "0988123456",
      shippingAddress: customerUser.address || "268 Lý Thường Kiệt, Q.10, TP.HCM",
      note: "Lắp ráp sẵn nguyên bộ + cài driver giúp mình",
      subtotalAmount: completedSubtotal,
      shippingFee: 0,
      totalAmount: completedSubtotal,
      paymentMethod: PaymentMethod.VNPAY,
      paymentStatus: PaymentStatus.PAID,
      status: OrderStatus.COMPLETED,
      approvedById: supportUser.id,
      packedById: warehouseUser.id,
      completedAt: completedDate,
      createdAt: completedDate,
      items: {
        create: completedVariants.map((v) => ({
          variantId: v.id,
          skuSnapshot: v.sku,
          productNameSnapshot: v.fullName,
          unitPrice: v.price,
          quantity: 1,
          warrantyMonthsSnapshot: v.warrantyMonths,
        })),
      },
      paymentTransactions: {
        create: {
          provider: PaymentMethod.VNPAY,
          transactionRef: "VNPAY-ORD-20261218-1001-99001",
          gatewayTransId: "14589201",
          amount: completedSubtotal,
          status: "SUCCESS",
          signatureVerified: true,
          paidAt: completedDate,
        },
      },
    },
    include: { items: true },
  });

  let sampleGpuSerial = "";
  let sampleGpuWarrantyId = "";

  for (const oi of sampleOrder1.items) {
    const firstAvailable = await prisma.inventoryItem.findFirst({
      where: { variantId: oi.variantId, status: SerialStatus.IN_STOCK },
      orderBy: { serialNumber: "asc" },
    });
    if (!firstAvailable) continue;

    await prisma.inventoryItem.update({
      where: { id: firstAvailable.id },
      data: {
        status: SerialStatus.SOLD,
        soldOrderItemId: oi.id,
      },
    });

    await prisma.stockMovement.create({
      data: {
        inventoryItemId: firstAvailable.id,
        type: StockMovementType.OUTBOUND_SALE,
        referenceCode: sampleOrder1.orderCode,
        performedById: warehouseUser.id,
        note: `Xuất kho theo đơn ${sampleOrder1.orderCode}`,
      },
    });

    const expDate = new Date(completedDate);
    expDate.setMonth(expDate.getMonth() + oi.warrantyMonthsSnapshot);

    const warranty = await prisma.warrantyRecord.create({
      data: {
        warrantyCode: `EW-2026-${firstAvailable.serialNumber.slice(-8)}`,
        inventoryItemId: firstAvailable.id,
        orderId: sampleOrder1.id,
        customerId: customerUser.id,
        serialNumberSnapshot: firstAvailable.serialNumber,
        skuSnapshot: oi.skuSnapshot,
        productNameSnapshot: oi.productNameSnapshot,
        warrantyMonths: oi.warrantyMonthsSnapshot,
        activatedAt: completedDate,
        expiresAt: expDate,
        status: WarrantyStatus.ACTIVE,
      },
    });

    if (oi.skuSnapshot === "VGA-ASUS-RTX4060-O8G-BLK") {
      sampleGpuSerial = firstAvailable.serialNumber;
      sampleGpuWarrantyId = warranty.id;
    }
  }

  // Create sample Support Ticket linked to Order #1 and VGA Serial Number
  const sampleTicket = await prisma.supportTicket.create({
    data: {
      ticketCode: "TCK-20261229-2001",
      customerId: customerUser.id,
      assignedStaffId: supportUser.id,
      category: TicketCategory.TECHNICAL,
      priority: TicketPriority.MEDIUM,
      subject: "Hỏi cách bật Resizable BAR và cập nhật VBIOS cho RTX 4060",
      orderId: sampleOrder1.id,
      serialNumber: sampleGpuSerial,
      warrantyRecordId: sampleGpuWarrantyId || undefined,
      status: TicketStatus.IN_PROGRESS,
      messages: {
        create: [
          {
            senderId: customerUser.id,
            message: `Chào shop, mình mua dàn PC đơn ${sampleOrder1.orderCode} có card RTX 4060 (SN: ${sampleGpuSerial}). Nhờ kỹ thuật hướng dẫn bật Resizable BAR trên main MSI B760M giúp mình nhé!`,
            isStaffReply: false,
          },
          {
            senderId: supportUser.id,
            message:
              "Chào anh Minh Quân! Anh khởi động máy nhấn phím Delete vào BIOS MSI -> Bật mục 'Above 4G memory/Crypto Currency mining' và chuyển 'Re-Size BAR Support' sang Enabled, sau đó nhấn F10 lưu lại là hoàn tất ạ.",
            isStaffReply: true,
          },
        ],
      },
    },
  });

  // 5. Seed Sample Order (#2) in PACKING status (awaiting Warehouse Staff to scan/assign Serial Numbers!)
  const packingVariants = [
    variantBySku.get("RAM-KST-D5-32G-6000-BLK")!,
    variantBySku.get("SSD-SAM-990EVO-1TB")!,
  ];
  const packingTotal = packingVariants.reduce((s, v) => s + v.price, 0);

  await prisma.order.create({
    data: {
      orderCode: "ORD-20261230-1002",
      userId: customerUser.id,
      recipientName: "Nguyễn Minh Quân",
      recipientPhone: "0988123456",
      shippingAddress: "268 Lý Thường Kiệt, Phường 14, Quận 10, TP.HCM",
      note: "Đơn nâng cấp lẻ RAM DDR5 + SSD 1TB (Đang chờ Kho gán Serial Number)",
      subtotalAmount: packingTotal,
      shippingFee: 0,
      totalAmount: packingTotal,
      paymentMethod: PaymentMethod.PAYOS,
      paymentStatus: PaymentStatus.PAID,
      status: OrderStatus.PACKING,
      approvedById: supportUser.id,
      items: {
        create: packingVariants.map((v) => ({
          variantId: v.id,
          skuSnapshot: v.sku,
          productNameSnapshot: v.fullName,
          unitPrice: v.price,
          quantity: 1,
          warrantyMonthsSnapshot: v.warrantyMonths,
        })),
      },
      paymentTransactions: {
        create: {
          provider: PaymentMethod.PAYOS,
          transactionRef: "PAYOS-ORD-20261230-1002-77002",
          gatewayTransId: "FT2636490012",
          amount: packingTotal,
          status: "SUCCESS",
          signatureVerified: true,
          paidAt: new Date(),
        },
      },
    },
  });

  console.log("✅ Seed completed successfully!");
  console.log(`   - 4 RBAC Users (Password: Password@123):`);
  console.log(`     * Admin:          ${adminUser.email}`);
  console.log(`     * Warehouse/Tech: ${warehouseUser.email}`);
  console.log(`     * CSKH/Sales:     ${supportUser.email}`);
  console.log(`     * Customer:       ${customerUser.email}`);
  console.log(`   - ${CATALOG_DATA.length} Products / ${variantBySku.size} SKU Variants`);
  console.log(`   - ${totalSerialsCreated} Physical Serial Numbers (InventoryItem)`);
  console.log(`   - Sample Completed Order: ${sampleOrder1.orderCode} (Sample E-Warranty SN: ${sampleGpuSerial})`);
  console.log(`   - Sample Support Ticket:  ${sampleTicket.ticketCode}`);
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
