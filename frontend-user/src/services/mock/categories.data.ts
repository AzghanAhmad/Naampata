import type { CategoryRef } from "@/types/listing";
// NO BACKEND YET: both lists below are fixed placeholders until the API serves amenity and language options.
/** BL Step 14 option list (admin data, BL 4.14.5). */
export const amenityGroups: { group: string; options: string[] }[] = [
  { group: "Getting there", options: ["Free Parking", "Paid Parking", "Valet Parking", "Wheelchair Accessible", "Elevator / Lift", "Ground Floor Access", "Near Public Transport", "EV Charging"] },
  { group: "While you're there", options: ["Free Wi-Fi", "Air Conditioned", "Waiting Area", "Washroom", "Family Seating", "Kids Area", "Pet Friendly", "Private Rooms / Cabins"] },
  { group: "Service style", options: ["Emergency Service", "Appointment Only", "Free Delivery"] },
  { group: "Staff", options: ["Female Staff Available", "Male Staff Available", "Sign Language Support", "Trained / Certified Staff", "Uniformed Staff", "Dedicated Customer Support"] },
  { group: "Payment accepted", options: ["Cash", "Card", "Bank transfer", "Mobile wallet", "Online Payment", "Instalment / Buy Now Pay Later"] },
];

/** TODO(spec): BL 4.10.5 language list is admin data; this is a placeholder sample. */
export const languageList: string[] = [
  "Arabic", "Bengali", "Chinese", "English", "French", "German", "Hindi", "Italian", "Japanese", "Korean",
  "Persian", "Polish", "Portuguese", "Punjabi", "Russian", "Spanish", "Tagalog", "Turkish", "Urdu", "Vietnamese",
];

// Mock-only: read by listings.data.ts (kept for user.service until it stops importing it). Not served to any screen.
/**
 * TODO(spec): the business category tree is data supplied separately and maintained by admin (BL 1.5).
 * These placeholder rows exercise a multi-level tree; the system "Other" rows are added by the API
 * (BL 4.3.7), so none are typed here.
 */
export const categories: CategoryRef[] = [
  { id: "c-food", name: "Food & Drink", path: ["Food & Drink"], slug: "food-and-drink" },
  { id: "c-bakery", name: "Bakery", path: ["Food & Drink", "Bakery"], slug: "bakery" },
  { id: "c-cakeshop", name: "Cake Shop", path: ["Food & Drink", "Bakery", "Cake Shop"], slug: "cake-shop" },
  { id: "c-restaurant", name: "Restaurant", path: ["Food & Drink", "Restaurant"], slug: "restaurant" },
  { id: "c-mexican", name: "Mexican", path: ["Food & Drink", "Restaurant", "Mexican"], slug: "mexican-restaurant" },
  { id: "c-tacos", name: "Taqueria", path: ["Food & Drink", "Restaurant", "Mexican", "Taqueria"], slug: "taqueria" },
  { id: "c-finedining", name: "Fine Dining Restaurant", path: ["Food & Drink", "Restaurant", "Fine Dining Restaurant"], slug: "fine-dining-restaurant" },
  { id: "c-brunch", name: "Brunch Restaurant", path: ["Food & Drink", "Restaurant", "Brunch Restaurant"], slug: "brunch-restaurant" },
  { id: "c-cafe", name: "CafÃ©", path: ["Food & Drink", "CafÃ©"], slug: "cafe" },
  { id: "c-home", name: "Home Services", path: ["Home Services"], slug: "home-services" },
  { id: "c-plumber", name: "Plumber", path: ["Home Services", "Plumber"], slug: "plumber" },
  { id: "c-electrician", name: "Electrician", path: ["Home Services", "Electrician"], slug: "electrician" },
  { id: "c-health", name: "Health & Beauty", path: ["Health & Beauty"], slug: "health-and-beauty" },
  { id: "c-salon", name: "Hair Salon", path: ["Health & Beauty", "Hair Salon"], slug: "hair-salon" },
  { id: "c-clinic", name: "Dental Clinic", path: ["Health & Beauty", "Dental Clinic"], slug: "dental-clinic" },
  { id: "c-auto", name: "Automotive", path: ["Automotive"], slug: "automotive" },
  { id: "c-mechanic", name: "Car Mechanic", path: ["Automotive", "Car Mechanic"], slug: "car-mechanic" },
  { id: "c-tech", name: "Technology", path: ["Technology"], slug: "technology" },
  { id: "c-webdev", name: "Web Design", path: ["Technology", "Web Design"], slug: "web-design" },
  { id: "c-mobile", name: "Mobile Repair", path: ["Technology", "Mobile Repair"], slug: "mobile-repair" },
  { id: "c-edu", name: "Education", path: ["Education"], slug: "education" },
  { id: "c-tutor", name: "Tutoring", path: ["Education", "Tutoring"], slug: "tutoring" },
];

