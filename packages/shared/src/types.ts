export type UserRole =
  | "CUSTOMER"
  | "WAREHOUSE_TECH"
  | "SUPPORT_SALES"
  | "ADMIN";

export type ComponentCategory =
  | "CPU"
  | "MAINBOARD"
  | "RAM"
  | "GPU"
  | "PSU"
  | "CASE"
  | "STORAGE"
  | "COOLER";

export const COMPONENT_CATEGORIES: ComponentCategory[] = [
  "CPU",
  "MAINBOARD",
  "RAM",
  "GPU",
  "STORAGE",
  "PSU",
  "CASE",
  "COOLER",
];

export const CATEGORY_LABELS_VI: Record<ComponentCategory, string> = {
  CPU: "Vi xử lý (CPU)",
  MAINBOARD: "Bo mạch chủ (Mainboard)",
  RAM: "Bộ nhớ trong (RAM)",
  GPU: "Card đồ họa (VGA)",
  STORAGE: "Ổ cứng (SSD / HDD)",
  PSU: "Nguồn máy tính (PSU)",
  CASE: "Vỏ máy tính (Case)",
  COOLER: "Tản nhiệt CPU (Cooler)",
};

export type RamStandard = "DDR4" | "DDR5";
export type MainboardFormFactor = "ATX" | "mATX" | "ITX";
export type PsuFormFactor = "ATX" | "SFX";
export type StorageInterface = "M2_NVME" | "SATA";

export interface CpuSpecs {
  socket: string;
  generation: string;
  cores: number;
  threads: number;
  baseClockGhz: number;
  boostClockGhz: number;
  tdpW: number;
  supportedRamTypes: RamStandard[];
  includesCooler: boolean;
  hasIntegratedGraphics: boolean;
  supportedChipsets?: string[];
}

export interface MainboardSpecs {
  socket: string;
  chipset: string;
  formFactor: MainboardFormFactor;
  ramType: RamStandard;
  ramSlots: number;
  maxRamGb: number;
  maxRamBusMhz: number;
  m2Slots: number;
  sataPorts: number;
  supportedGenerations?: string[];
  biosNote?: string;
}

export interface RamSpecs {
  ramType: RamStandard;
  capacityGb: number; // Total kit capacity (e.g., 32 for 2x16GB)
  modules: number;    // Number of physical sticks in kit (e.g., 1 or 2)
  busMhz: number;
  casLatency?: string;
  color?: string;
}

export interface GpuSpecs {
  chipset: string;
  vramGb: number;
  tdpW: number;
  recommendedPsuW: number;
  lengthMm: number;
  powerConnector: "NONE" | "8-PIN" | "DUAL-8-PIN" | "12VHPWR";
}

export interface PsuSpecs {
  wattageW: number;
  efficiency: string;
  modular: "Non-Modular" | "Semi-Modular" | "Full-Modular";
  formFactor: PsuFormFactor;
  has12vhpwr: boolean;
}

export interface CaseSpecs {
  supportedFormFactors: MainboardFormFactor[];
  maxGpuLengthMm: number;
  maxCoolerHeightMm: number;
  maxRadiatorMm: number;
  supportedPsuFormFactors?: PsuFormFactor[];
}

export interface StorageSpecs {
  interface: StorageInterface;
  capacityGb: number;
  formFactor: string;
  readMbPs: number;
  writeMbPs: number;
}

export interface CoolerSpecs {
  coolerType: "AIR" | "AIO";
  supportedSockets: string[];
  heightMm: number;
  radiatorSizeMm: number;
  maxTdpW: number;
}

export type HardwareSpecs =
  | CpuSpecs
  | MainboardSpecs
  | RamSpecs
  | GpuSpecs
  | PsuSpecs
  | CaseSpecs
  | StorageSpecs
  | CoolerSpecs
  | Record<string, unknown>;

export interface BuilderPartInput {
  variantId: string;
  sku: string;
  name: string;
  category: ComponentCategory;
  price: number;
  quantity: number;
  inStock?: number;
  specs: Record<string, unknown>;
}

export type IssueSeverity = "ERROR" | "WARNING" | "INFO";

export type RuleGroup =
  | "SOCKET_CHIPSET"
  | "RAM_COMPATIBILITY"
  | "POWER_SUPPLY"
  | "PHYSICAL_CLEARANCE"
  | "STORAGE_SLOTS"
  | "COOLING_GRAPHICS"
  | "INVENTORY";

export interface CompatibilityIssue {
  code: string;
  severity: IssueSeverity;
  ruleGroup: RuleGroup;
  message: string;
  involvedCategories: ComponentCategory[];
}

export interface BuildMetrics {
  totalPriceVnd: number;
  cpuTdpW: number;
  gpuTdpW: number;
  otherComponentsW: number;
  estimatedPowerW: number;
  recommendedPsuW: number;
  selectedPsuW: number;
  psuHeadroomPercent: number | null;
  ramModulesUsed: number;
  ramSlotsAvailable: number | null;
  totalRamGb: number;
  m2Used: number;
  m2Available: number | null;
  sataUsed: number;
  sataAvailable: number | null;
}

export interface CompatibilityReport {
  isCompatible: boolean;
  isCompleteBuild: boolean;
  missingEssentialCategories: ComponentCategory[];
  issues: CompatibilityIssue[];
  errors: CompatibilityIssue[];
  warnings: CompatibilityIssue[];
  metrics: BuildMetrics;
}
