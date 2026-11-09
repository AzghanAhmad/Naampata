import type { Review } from "@/types/engagement";
import type { ItemBase, ItemDetails, ItemVenue } from "@/types/item";

const img = (seed: string) => `https://picsum.photos/seed/${seed}/800/600`;

export const reviewsByListing: Record<string, Review[]> = {
  "l-1": [
    { id: "r-1", authorName: "Emily C.", stars: 5, text: "Best sourdough in Downtown. The birthday cake for my son was exactly what we asked for.", photos: [img("cake-1")], helpfulCount: 14, markedHelpful: false, state: "PUBLISHED", reply: { businessName: "Main Street Bakery", text: "Thank you Emily! Happy birthday to your son.", at: "2026-10-12T10:00:00Z" }, createdAt: "2026-10-11T18:20:00Z" },
    { id: "r-2", authorName: "Jason W.", stars: 4, text: "Cinnamon rolls are always fresh. Gets busy in the evening, so go early.", photos: [], helpfulCount: 6, markedHelpful: false, state: "PUBLISHED", createdAt: "2026-10-02T12:00:00Z" },
    { id: "r-3", authorName: "Megan L.", stars: 5, text: "Ordered by text and it was delivered in 40 minutes.", photos: [], helpfulCount: 2, markedHelpful: false, state: "PUBLISHED", createdAt: "2026-09-18T09:00:00Z" },
    { id: "r-4", authorName: "Ryan T.", stars: 2, text: "Fruit cake was dry this time.", photos: [], helpfulCount: 1, markedHelpful: false, state: "PUBLISHED", createdAt: "2026-08-30T16:00:00Z" },
  ],
  "l-3": [
    { id: "r-5", authorName: "David M.", stars: 5, text: "Painless root canal, very professional team.", photos: [], helpfulCount: 22, markedHelpful: false, state: "PUBLISHED", createdAt: "2026-10-15T11:00:00Z" },
  ],
};

const H = 3_600_000;
/** Auction demo rows are relative to page load so their timing badges and states never go stale. */
const at = (hours: number) => new Date(Math.round((Date.now() + hours * H) / H) * H).toISOString();
const austinBakery: ItemVenue = { source: "LISTING_ADDRESS", name: "Main Street Bakery", countryCode: "US", countryName: "United States", cityId: "4671654", cityName: "Austin", region: "Texas", street: "245 Main Street", landmark: "Across from City Library", area: "Downtown", areaChecked: true, pin: { lat: 30.2672, lng: -97.7431 } };
const eastsideHall: ItemVenue = { source: "ELSEWHERE", name: "Eastside Auction Hall", countryCode: "US", countryName: "United States", cityId: "4671654", cityName: "Austin", region: "Texas", street: "1100 E 7th Street", area: "East Austin", areaChecked: true, pin: { lat: 30.2625, lng: -97.7205 } };
const denverClinic: ItemVenue = { source: "LISTING_ADDRESS", name: "Smile Dental Clinic", countryCode: "US", countryName: "United States", cityId: "5419384", cityName: "Denver", region: "Colorado", street: "1600 Market Street", area: "LoDo", areaChecked: true, pin: { lat: 39.753, lng: -105.0 } };
const austin = { level: "CITY" as const, placeId: "4671654", place: "Austin, Texas" };

export const items: (ItemBase & { details?: ItemDetails })[] = [
  { id: "i-1", kind: "OFFER", listingId: "l-1", listingName: "Main Street Bakery", title: "20% off all birthday cakes this week", description: "Order any custom birthday cake and get 20% off. Valid for pickup and delivery.", images: [img("offer-cake")], category: "Money Off", searchTerms: ["cake", "birthday"], state: "LIVE", daysExhausted: false, daysLeft: 5, daysBought: 10, daysUsed: 5, reach: austin, delivery: "IN_PERSON", visibleFrom: "2026-10-25T00:00:00Z", visibleUntil: "2026-11-03T23:59:00Z", startsAt: "2026-10-25T00:00:00Z", endsAt: "2026-11-03T23:59:00Z", createdAt: "2026-10-24T10:00:00Z" },
  { id: "i-2", kind: "EVENT", listingId: "l-1", listingName: "Main Street Bakery", title: "Kids' cupcake decorating workshop", description: "A Saturday morning workshop for children aged 6–12. All materials included.", images: [img("event-cupcake")], category: "Workshops & Training", searchTerms: ["kids", "workshop"], state: "SCHEDULED", daysExhausted: false, daysLeft: 12, daysBought: 12, daysUsed: 0, reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago", visibleFrom: "2026-10-28T00:00:00Z", startsAt: "2026-11-08T10:00:00Z", endsAt: "2026-11-08T13:00:00Z", createdAt: "2026-10-20T10:00:00Z" },
  { id: "i-3", kind: "OFFER", listingId: "l-1", listingName: "Main Street Bakery", title: "Buy 2 dozen cookies, get 6 free", description: "Every Friday.", images: [img("offer-cookies")], category: "Buy & Get Free", searchTerms: ["cookies"], state: "PENDING", daysExhausted: true, daysLeft: 0, reach: austin, delivery: "IN_PERSON", visibleFrom: "2026-10-29T00:00:00Z", submittedAt: "2026-10-28T10:00:00Z", createdAt: "2026-10-28T10:00:00Z" },
  { id: "i-4", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Used commercial oven — reserve auction", description: "Rational combi oven, 2019, working order.", images: [img("auction-oven")], category: "Shop, Office & Restaurant Equipment", searchTerms: ["oven"], state: "DRAFT", daysExhausted: true, daysLeft: 0, reach: austin, delivery: "IN_PERSON", timezone: "America/Chicago", auction: { reserve: "RESERVE", biddingMethod: "TIMED" }, visibleFrom: at(24), startsAt: at(72), updatedAt: "2026-10-26T10:00:00Z", createdAt: "2026-10-26T10:00:00Z" },
  { id: "i-5", kind: "OPPORTUNITY", listingId: "l-1", listingName: "Main Street Bakery", title: "Franchise partners wanted in Dallas", description: "Proven bakery model with training and supply chain.", images: [img("opp-franchise")], category: "Franchise", searchTerms: ["franchise"], state: "ENDED", daysExhausted: false, daysLeft: 0, daysBought: 90, daysUsed: 90, reach: { level: "NATIONAL", placeId: "US", place: "United States" }, visibleFrom: "2026-07-01T00:00:00Z", visibleUntil: "2026-09-30T23:59:00Z", createdAt: "2026-06-28T10:00:00Z" },
  {
    id: "i-6", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Bakery equipment clear-out — ovens, mixers, display cases",
    description: "Over 60 lots from our old production kitchen: two deck ovens, three spiral mixers, proofing cabinets, refrigerated display cases and smallwares. Everything is in working order and can be inspected before the sale.",
    images: [img("auction-mixers"), img("auction-display"), img("auction-deckoven")], category: "Shop, Office & Restaurant Equipment", searchTerms: ["ovens", "mixers", "bakery", "restaurant"],
    state: "LIVE", daysExhausted: false, daysLeft: 5, daysBought: 7, daysUsed: 2, reach: { level: "REGIONAL", placeId: "us-tx", place: "Texas" }, delivery: "HYBRID", venue: eastsideHall, timezone: "America/Chicago",
    auction: { biddingLink: "https://bid.example.com/eastside-1142", biddingMethod: "TIMED", reserve: "NO_RESERVE", startingPrice: "Lots from $25", viewingTimes: "Friday 9 am – 5 pm at the hall, or by appointment.", howToTakePart: "Register at the hall desk or on the bidding site. Photo ID needed to collect.", terms: "Sold as seen. Payment and collection within 48 hours." },
    visibleFrom: at(-48), visibleUntil: at(72), startsAt: at(30), endsAt: at(78), submittedAt: at(-50), createdAt: at(-52),
  },
  {
    id: "i-7", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Delivery van fleet sale — three Ford Transits", description: "Three 2020 Ford Transit vans, serviced every year. Keys and logbooks at the sale.",
    images: [img("auction-vans")], category: "Vehicles", searchTerms: ["vans", "transit", "fleet"], state: "LIVE", daysExhausted: true, daysLeft: 0, daysBought: 0, daysUsed: 0, reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago",
    auction: { biddingMethod: "LIVE", reserve: "RESERVE", startingPrice: "From $9,000" }, visibleFrom: at(-3), startsAt: at(96), endsAt: at(110), endsComputed: true, submittedAt: at(-4), createdAt: at(-6),
  },
  {
    id: "i-8", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Vintage shop fittings — online auction", description: "Oak counters, brass scales and enamel signs from our first shop.",
    images: [img("auction-fittings")], category: "Antiques, Art & Collectibles", searchTerms: ["vintage", "fittings"], state: "PENDING", daysExhausted: true, daysLeft: 0, reach: austin, delivery: "ONLINE", timezone: "America/Chicago",
    auction: { biddingLink: "https://bid-unsafe.example.net/lot-7", reserve: "NO_RESERVE" }, visibleFrom: at(10), startsAt: at(50), submittedAt: at(-20), checkFailure: { reason: "The bidding link https://bid-unsafe.example.net/lot-7 failed the link safety check." }, updatedAt: at(-20), createdAt: at(-22),
  },
  {
    id: "i-9", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Court-ordered gold coin sale", description: "Rare gold coins.", images: [img("auction-coins")], category: "Gold, Jewellery & Watches", searchTerms: ["gold", "coins"],
    state: "REMOVED", daysExhausted: false, daysLeft: 0, daysBought: 3, daysUsed: 1, reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago", auction: { reserve: "NO_RESERVE" },
    visibleFrom: at(-200), startsAt: at(-150), endsAt: at(-140), removal: { reason: "The title describes a court-ordered sale, which reports said was not true." }, createdAt: at(-210),
  },
  {
    id: "i-10", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Bakery equipment clear-out", description: "Ovens, mixers and display cases.", images: [img("auction-mixers")], category: "Shop, Office & Restaurant Equipment", searchTerms: ["ovens"],
    state: "CANCELLED", daysExhausted: false, daysLeft: 0, daysBought: 2, daysUsed: 0, reach: austin, delivery: "IN_PERSON", venue: eastsideHall, timezone: "America/Chicago", auction: { reserve: "RESERVE", biddingMethod: "LIVE" },
    visibleFrom: at(-60), startsAt: at(30), endsAt: at(40), republishedAsId: "i-6", createdAt: at(-70),
  },
  {
    id: "i-11", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Holiday stock clearance — mixed lots", description: "Overstock packaging, cake boards and seasonal decorations.", images: [img("auction-stock")], category: "Mixed Lots & Surplus Stock", searchTerms: ["packaging", "overstock"],
    state: "ENDED", daysExhausted: false, daysLeft: 0, daysBought: 3, daysUsed: 3, reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago", auction: { reserve: "NO_RESERVE", biddingMethod: "LIVE", startingPrice: "Lots from $5" },
    visibleFrom: at(-96), startsAt: at(-30), endsAt: at(-24), rating: { average: 4.5, count: 2, breakdown: { 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 } }, createdAt: at(-100),
  },
  {
    id: "i-12", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Spring café furniture auction", description: "Tables, chairs and bar stools.", images: [img("auction-furniture")], category: "Furniture & Home Goods", searchTerms: ["tables", "chairs"],
    state: "ARCHIVED", daysExhausted: false, daysLeft: 0, daysBought: 4, daysUsed: 4, reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago", auction: { reserve: "RESERVE" },
    visibleFrom: at(-1100), startsAt: at(-1010), endsAt: at(-1000), createdAt: at(-1110),
  },
  {
    id: "i-13", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Online auction: espresso machines and grinders", description: "Six commercial espresso machines and eight grinders, all descaled and tested. Timed online sale over ten days.", images: [img("auction-espresso")], category: "Shop, Office & Restaurant Equipment", searchTerms: ["espresso", "coffee", "grinders"],
    state: "SCHEDULED", daysExhausted: false, daysLeft: 12, daysBought: 12, daysUsed: 0, reach: { level: "NATIONAL", placeId: "US", place: "United States" }, delivery: "ONLINE", timezone: "America/Chicago",
    auction: { biddingLink: "https://bid.example.com/espresso-ten-day", biddingMethod: "TIMED", reserve: "NO_RESERVE", startingPrice: "From $150", terms: "Buyer arranges shipping." }, visibleFrom: at(24), visibleUntil: at(288), startsAt: at(48), endsAt: at(288), createdAt: at(-30),
  },
  {
    id: "i-14", kind: "AUCTION", listingId: "l-3", listingName: "Smile Dental Clinic", title: "Dental chairs and X-ray units", description: "Four dental chairs and two wall-mounted X-ray units from our old surgery.", images: [img("auction-dental")], category: "Machinery & Industrial Equipment", searchTerms: ["dental", "xray", "medical"],
    state: "LIVE", daysExhausted: false, daysLeft: 2, daysBought: 3, daysUsed: 1, reach: { level: "CITY", placeId: "5419384", place: "Denver, Colorado" }, delivery: "IN_PERSON", venue: denverClinic, timezone: "America/Denver",
    auction: { biddingMethod: "LIVE", reserve: "RESERVE", viewingTimes: "On the day from 8 am." }, visibleFrom: at(-30), startsAt: at(-2), endsAt: at(6), createdAt: at(-40),
  },
  {
    id: "i-15", kind: "AUCTION", listingId: "l-1", listingName: "Main Street Bakery", title: "Classic delivery bikes — sealed bid", description: "Five restored cargo bikes used for our neighborhood deliveries.", images: [img("auction-bikes")], category: "Vehicles", searchTerms: ["bikes", "cargo"],
    state: "LIVE", flags: ["UNDER_REVIEW"], daysExhausted: false, daysLeft: 6, daysBought: 6, daysUsed: 1, reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago",
    auction: { biddingMethod: "SEALED", reserve: "RESERVE", howToTakePart: "Hand your sealed bid to the counter staff." }, visibleFrom: at(-20), startsAt: at(120), endsAt: at(126), createdAt: at(-26),
  },
  // Offers, events and opportunities for the public browse screens (OF 9, EV 9, BO 9).
  {
    id: "i-16", kind: "EVENT", listingId: "l-1", listingName: "Main Street Bakery", title: "Saturday sourdough baking class", description: "Learn to shape, proof and bake a sourdough loaf. Every guest takes a loaf home.",
    images: [img("event-sourdough")], category: "Workshops & Training", searchTerms: ["sourdough", "baking", "class"], state: "LIVE", daysExhausted: false, daysLeft: 6, daysBought: 7, daysUsed: 1,
    reach: austin, delivery: "IN_PERSON", venue: austinBakery, timezone: "America/Chicago", visibleFrom: at(-24), visibleUntil: at(144), startsAt: at(30), endsAt: at(33), createdAt: at(-30),
    details: { entry: "Paid", price: "$35 per person", bookingLink: "https://book.example.com/sourdough-class" },
  },
  {
    id: "i-17", kind: "EVENT", listingId: "l-1", listingName: "Main Street Bakery", title: "Webinar: starting a home bakery", description: "Licences, pricing and your first customers, explained by our head baker. Questions welcome.",
    images: [img("event-webinar")], category: "Conferences & Summits", searchTerms: ["webinar", "bakery", "startup"], state: "LIVE", daysExhausted: false, daysLeft: 9, daysBought: 10, daysUsed: 1,
    reach: { level: "NATIONAL", placeId: "US", place: "United States" }, delivery: "ONLINE", timezone: "America/Chicago", visibleFrom: at(-12), visibleUntil: at(216), startsAt: at(72), endsAt: at(74), createdAt: at(-20),
    details: { entry: "Free", joinLink: "https://meet.example.com/home-bakery" },
  },
  {
    id: "i-18", kind: "OFFER", listingId: "l-1", listingName: "Main Street Bakery", title: "Free delivery on orders over $30 this month", description: "Order $30 or more and we bring it to your door at no charge until the end of the month.",
    images: [img("offer-delivery")], category: "Free Add-On", searchTerms: ["delivery", "free"], state: "LIVE", daysExhausted: false, daysLeft: 14, daysBought: 15, daysUsed: 1,
    reach: austin, delivery: "WE_COME_TO_YOU", timezone: "America/Chicago", visibleFrom: at(-24), visibleUntil: at(336), startsAt: at(-24), endsAt: at(360), createdAt: at(-30),
  },
  {
    id: "i-19", kind: "OFFER", listingId: "l-3", listingName: "Smile Dental Clinic", title: "First check-up free for new patients", description: "Book a first visit and the exam is on us. X-rays are charged separately.",
    images: [img("offer-checkup")], category: "Free Trial / First Free", searchTerms: ["checkup", "dentist", "free"], state: "LIVE", daysExhausted: false, daysLeft: 20, daysBought: 21, daysUsed: 1,
    reach: { level: "CITY", placeId: "5419384", place: "Denver, Colorado" }, delivery: "IN_PERSON", timezone: "America/Denver", visibleFrom: at(-24), visibleUntil: at(480), startsAt: at(-24), endsAt: at(48), createdAt: at(-30),
  },
  {
    id: "i-20", kind: "OPPORTUNITY", listingId: "l-1", listingName: "Main Street Bakery", title: "Open a Main Street Bakery franchise in your city", description: "A proven neighborhood bakery model with training, a supply chain and a launch team. We are looking for owner-operators.",
    images: [img("opp-franchise-open")], category: "Franchise", searchTerms: [], state: "LIVE", daysExhausted: false, daysLeft: 30, daysBought: 31, daysUsed: 1,
    reach: { level: "NATIONAL", placeId: "US", place: "United States" }, timezone: "America/Chicago", visibleFrom: at(-24), visibleUntil: at(720), endsAt: at(24 * 90), createdAt: at(-30),
    details: { franchiseType: "Unit", totalInvestment: "$120,000 to $180,000", franchiseFee: "$30,000", royalty: "Percentage of revenue", agreementLength: "5–10 years", support: ["Training", "Marketing", "Setup help"], existingFranchisees: "14", minSpace: "1200", minSpaceUnit: "sq ft" },
  },
  {
    id: "i-21", kind: "OPPORTUNITY", listingId: "l-1", listingName: "Main Street Bakery", title: "Sell our sourdough kits in your community", description: "Resell take-home sourdough kits to friends, schools and local shops. We handle baking and shipping.",
    images: [], category: "Reseller & Agency", searchTerms: [], state: "LIVE", daysExhausted: false, daysLeft: 25, daysBought: 26, daysUsed: 1,
    reach: austin, timezone: "America/Chicago", visibleFrom: at(-48), visibleUntil: at(600), endsAt: at(24 * 60), createdAt: at(-50),
    details: { seeking: ["Resellers", "Online resellers"], willSell: "Sourdough baking kits", earningModel: "Fixed margin", investmentNeeded: "None", workMode: ["Online", "From home"], experience: "None", support: ["Samples", "Marketing material"] },
  },
  {
    id: "i-22", kind: "OPPORTUNITY", listingId: "l-3", listingName: "Smile Dental Clinic", title: "Dentist wanted to join our practice as a working partner", description: "Join an established Denver clinic. You bring your skills and your own patients; we provide the rooms and equipment.",
    images: [img("opp-partner")], category: "Partnership / Joint Venture", searchTerms: [], state: "LIVE", daysExhausted: false, daysLeft: 40, daysBought: 41, daysUsed: 1,
    reach: { level: "CITY", placeId: "5419384", place: "Denver, Colorado" }, timezone: "America/Denver", visibleFrom: at(-72), visibleUntil: at(900), endsAt: at(24 * 120), createdAt: at(-80),
    details: { partnershipType: "Working partner", partnerBrings: ["Skills", "Full-time involvement"], profitSharing: "Based on contribution", role: "Lead dentist, three days a week" },
  },
  {
    id: "i-23", kind: "OPPORTUNITY", listingId: "l-1", listingName: "Main Street Bakery", title: "Established café for sale in downtown Austin", description: "Our sister café is for sale with its lease, equipment and loyal customers. Owner is retiring.",
    images: [img("opp-cafe-sale")], category: "Business for Sale", searchTerms: [], state: "LIVE", daysExhausted: false, daysLeft: 50, daysBought: 51, daysUsed: 1,
    reach: austin, timezone: "America/Chicago", visibleFrom: at(-96), visibleUntil: at(1100), endsAt: at(24 * 150), createdAt: at(-100),
    details: { saleType: "Full business", askingPrice: "Price on request", negotiable: "Yes", reasonForSale: "Retirement", yearsInOperation: "11", property: "Rented", included: ["Equipment", "Stock", "Staff", "Customer base"], staffCount: "6", handover: "Full handover training" },
  },
];

/** Reviews of one item (RV 1.3), kept apart from the business's own reviews. */
export const itemReviews: Record<string, Review[]> = {
  "i-11": [
    { id: "ir-1", authorName: "Laura P.", stars: 5, text: "Well organized, lots were exactly as described.", photos: [], helpfulCount: 3, markedHelpful: false, state: "PUBLISHED", createdAt: at(-20) },
    { id: "ir-2", authorName: "Kevin S.", stars: 4, text: "Good prices. Collection took a while.", photos: [], helpfulCount: 0, markedHelpful: false, state: "PUBLISHED", createdAt: at(-18) },
  ],
};
