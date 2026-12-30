import React from "react";
import {
  Cpu,
  CircuitBoard,
  MemoryStick,
  MonitorPlay,
  HardDrive,
  Zap,
  Box,
  Fan,
} from "lucide-react";

export function HardwareVisual({
  category,
  size = 42,
}: {
  category: string;
  size?: number;
}) {
  const iconProps = { size, strokeWidth: 1.5 };
  switch (category) {
    case "CPU":
      return <Cpu {...iconProps} />;
    case "MAINBOARD":
      return <CircuitBoard {...iconProps} />;
    case "RAM":
      return <MemoryStick {...iconProps} />;
    case "GPU":
      return <MonitorPlay {...iconProps} />;
    case "STORAGE":
      return <HardDrive {...iconProps} />;
    case "PSU":
      return <Zap {...iconProps} />;
    case "CASE":
      return <Box {...iconProps} />;
    case "COOLER":
      return <Fan {...iconProps} />;
    default:
      return <Cpu {...iconProps} />;
  }
}
