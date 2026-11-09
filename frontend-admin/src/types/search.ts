export interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface SearchResults {
  accounts: SearchHit[];
  listings: SearchHit[];
  items: SearchHit[];
}
