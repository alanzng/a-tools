import { CalendarClock } from "lucide-react";
import type { ToolDescriptor } from "@/kit";

const tool: ToolDescriptor = {
  slug: "cron-checker",
  name: "Cron Checker",
  description:
    "Explain a cron expression and list its next runs in UTC and local time.",
  category: "converters",
  keywords: [
    "cron",
    "crontab",
    "schedule",
    "expression",
    "next run",
    "utc",
    "timezone",
    "kubernetes",
    "github actions",
  ],
  icon: CalendarClock,
  component: () => import("./Tool"),
};

export default tool;
