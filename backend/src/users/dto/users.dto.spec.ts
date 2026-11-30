import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { UpdateProfileDto } from "./users.dto";

const errorsFor = (phone: string) => validateSync(plainToInstance(UpdateProfileDto, { phone })).filter((e) => e.property === "phone");

describe("UpdateProfileDto phone", () => {
  it.each(["+923331234567", "+15125550123", "+44 20 7946 0123", "+971501234567", "+233201234567"])("accepts international number %s", (p) => {
    expect(errorsFor(p)).toHaveLength(0);
  });
  it.each(["abc", "123", "+1"])("rejects %s", (p) => {
    expect(errorsFor(p).length).toBeGreaterThan(0);
  });
});
