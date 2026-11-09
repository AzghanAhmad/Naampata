"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui";

const loading = () => <Skeleton className="h-60 w-full rounded-xl" />;

/** Charts load on demand so the chart library never weighs on the queue screens. */
export const LineChart = dynamic(() => import("./line-chart"), { ssr: false, loading });
export const BarChart = dynamic(() => import("./bar-chart"), { ssr: false, loading });
