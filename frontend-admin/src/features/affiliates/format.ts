export const pkr = (n: number | null | undefined): string => (n === null || n === undefined ? "—" : `PKR ${n.toLocaleString("en-US")}`);
