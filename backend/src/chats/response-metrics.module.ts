import { Module } from "@nestjs/common";
import { ResponseMetricsService } from "./response-metrics.service";

/** Standalone so search and businesses can use the measurement without importing the chat module. */
@Module({ providers: [ResponseMetricsService], exports: [ResponseMetricsService] })
export class ResponseMetricsModule {}
