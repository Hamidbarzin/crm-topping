import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateCompensation, type CompensationInput } from "./compensation.ts";

const allGatesPass = {
  firstOrder: true,
  crmVerified: true,
  invoicePaid: true,
  noDispute: true,
  nodeCompliance: true,
  leadSourceLogged: true,
};

function baseInput(overrides: Partial<CompensationInput> = {}): CompensationInput {
  return {
    monthlyRevenue: 2000,
    scenario: "A",
    leadGenerator: "Shayan",
    fieldSalesPerson: "Field Rep",
    closerPerson: "Closer Rep",
    gates: allGatesPass,
    ...overrides,
  };
}

describe("calculateCompensation", () => {
  it("applies 4.5% commission rate for $2,000/month revenue", () => {
    const result = calculateCompensation(baseInput());
    assert.equal(result.commissionRate, 0.045);
    assert.equal(result.commissionPool, 90);
    assert.equal(result.operationalProfit, 800);
  });

  it("splits scenario A commission 50/50 between field sales and closer", () => {
    const result = calculateCompensation(baseInput());
    const field = result.payouts.find((p) => p.role === "Field Sales");
    const closer = result.payouts.find((p) => p.role === "Closer");
    assert.equal(field?.amount, 45);
    assert.equal(closer?.amount, 45);
    assert.equal(field?.status, "confirmed");
  });

  it("uses 70/30 split for scenario B with no lead-gen bonus", () => {
    const result = calculateCompensation(baseInput({ scenario: "B", leadGenerator: "none" }));
    const field = result.payouts.find((p) => p.role === "Field Sales");
    const closer = result.payouts.find((p) => p.role === "Closer");
    assert.equal(field?.amount, 63);
    assert.equal(closer?.amount, 27);
    assert.equal(result.payouts.some((p) => p.role === "Lead Gen"), false);
  });

  it("blocks all variable pay when a hard gate fails", () => {
    const result = calculateCompensation(
      baseInput({ gates: { ...allGatesPass, invoicePaid: false } }),
    );
    assert.equal(result.blocked, true);
    assert.equal(result.totalAcquisitionCost, 0);
    assert.ok(result.payouts.every((p) => p.amount === 0));
  });

  it("awards $50 lead bonus for $2,000/month customer in scenario A", () => {
    const result = calculateCompensation(baseInput());
    const leadGen = result.payouts.find((p) => p.role === "Lead Gen");
    assert.equal(leadGen?.amount, 50);
    assert.equal(leadGen?.person, "Shayan");
  });

  it("keeps strategic bonus pending until founder approval", () => {
    const result = calculateCompensation(
      baseInput({ monthlyRevenue: 12000, strategicType: "over_10k", founderApproved: false }),
    );
    const strategic = result.payouts.find((p) => p.role === "Strategic Bonus");
    assert.equal(strategic?.status, "pending");
    assert.equal(strategic?.amount, 0);
    assert.ok(result.flags.some((f) => f.toLowerCase().includes("pending")));
  });
});
