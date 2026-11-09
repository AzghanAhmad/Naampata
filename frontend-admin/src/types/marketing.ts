export type NewsEmailState = "Draft" | "Tested" | "Sending" | "Sent" | "Stopped";

export type AudienceKind = "all" | "countries" | "owners" | "others";

export interface Audience {
  kind: AudienceKind;
  countries: string[];
}

export interface NewsEmail {
  id: string;
  subject: string;
  body: string;
  audience: Audience;
  state: NewsEmailState;
  sender: string;
  createdAt: string;
  updatedAt: string;
  testedAt: string | null;
  sentAt: string | null;
  reached: number | null;
}

export interface NewsEmailInput {
  subject: string;
  body: string;
  audience: Audience;
}

export interface MarketingStatus {
  state: "On" | "Paused";
  pausedBy: string | null;
  pausedAt: string | null;
  pausedByBrake: boolean;
  comebackTemplate: string;
}
