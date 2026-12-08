-- Reports can also be about a customer Request or a chat (AP 4.2).
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'REQUEST';
ALTER TYPE "ReportTargetType" ADD VALUE IF NOT EXISTS 'CHAT';
