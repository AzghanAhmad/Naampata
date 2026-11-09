/** AL 4.2 / AL 8.3: emails and phones are shown masked on screens, e.g. "h•••@gmail.com". */
export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  return `${local.charAt(0)}•••@${domain}`;
}

export function maskPhone(phone: string) {
  if (phone.length <= 4) return phone;
  return `${phone.slice(0, 2)}•••${phone.slice(-2)}`;
}
