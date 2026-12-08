export interface Country {
  code: string;
  name: string;
  slug: string;
}

export interface City {
  id: string;
  name: string;
  slug: string;
  region: string;
  regionId?: string;
  countryCode: string;
}

export interface Region {
  id: string;
  name: string;
  countryCode: string;
}
