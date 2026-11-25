import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional } from "class-validator";

export const ANALYTICS_WINDOWS = ["today", "7d", "30d", "12m", "all"] as const;
export type AnalyticsWindow = (typeof ANALYTICS_WINDOWS)[number];

export const TIMESERIES_METRICS = ["users", "businesses", "listings", "searches", "businessViews", "listingViews", "reviews", "reports"] as const;
export type TimeseriesMetric = (typeof TIMESERIES_METRICS)[number];

export class WindowQueryDto {
  @ApiPropertyOptional({ enum: ANALYTICS_WINDOWS, default: "30d", description: "Fixed windows only; there are no custom ranges." })
  @IsOptional()
  @IsIn(ANALYTICS_WINDOWS as unknown as string[])
  window: AnalyticsWindow = "30d";
}

export class TimeseriesQueryDto extends WindowQueryDto {
  @ApiProperty({ enum: TIMESERIES_METRICS })
  @IsIn(TIMESERIES_METRICS as unknown as string[])
  metric: TimeseriesMetric;
}
