
import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const address1 = accounts.get("wallet_1")!;
const address2 = accounts.get("wallet_2")!;
const address3 = accounts.get("wallet_3")!;

describe("Payment Escrow Contract", () => {
  
  beforeEach(() => {
    simnet.setEpoch("3.0");
  });

  describe("Deposit Funds", () => {
    
    it("successfully deposits funds into escrow", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("updates escrow balance after deposit", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeUint(1000000);
    });

    it("accepts multiple deposits", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(500000)],
        address1
      );

      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(500000)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeUint(1000000);
    });

    it("rejects zero deposit", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(0)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(304)); // ERR-INVALID-AMOUNT
    });
  });

  describe("Allocate to Milestone", () => {
    
    beforeEach(() => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );
    });

    it("successfully allocates funds to milestone", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(200000)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("reduces available balance after allocation", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(200000)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeUint(800000);
    });

    it("allocates to multiple milestones", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(300000)],
        address1
      );

      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(2), Cl.uint(400000)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("rejects allocation exceeding available balance", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(2000000)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(303)); // ERR-INSUFFICIENT-FUNDS
    });

    it("rejects double allocation to same milestone", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(200000)],
        address1
      );

      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(100000)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(305)); // ERR-FUNDS-ALREADY-ALLOCATED
    });

    it("rejects allocation for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(999), Cl.uint(1), Cl.uint(200000)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(301)); // ERR-PROJECT-NOT-FOUND
    });
  });

  describe("Release Payment", () => {
    
    beforeEach(() => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );

      simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(200000)],
        address1
      );
    });

    it("successfully releases payment to recipient", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "release-payment",
        [Cl.uint(1), Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("marks allocation as released", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "release-payment",
        [Cl.uint(1), Cl.uint(1), Cl.principal(address2)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "is-payment-released",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });

    it("rejects double release", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "release-payment",
        [Cl.uint(1), Cl.uint(1), Cl.principal(address2)],
        address1
      );

      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "release-payment",
        [Cl.uint(1), Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(307)); // ERR-FUNDS-ALREADY-RELEASED
    });

    it("rejects release of non-allocated milestone", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "release-payment",
        [Cl.uint(1), Cl.uint(99), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(302)); // ERR-MILESTONE-NOT-FOUND
    });
  });

  describe("Refund Funds", () => {
    
    beforeEach(() => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );
    });

    it("successfully refunds unallocated funds", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "refund-funds",
        [Cl.uint(1), Cl.principal(address1), Cl.uint(500000)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("reduces available balance after refund", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "refund-funds",
        [Cl.uint(1), Cl.principal(address1), Cl.uint(500000)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeUint(500000);
    });

    it("rejects refund exceeding available balance", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "refund-funds",
        [Cl.uint(1), Cl.principal(address1), Cl.uint(2000000)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(303)); // ERR-INSUFFICIENT-FUNDS
    });

    it("rejects zero refund", () => {
      const { result } = simnet.callPublicFn(
        "payment-escrow",
        "refund-funds",
        [Cl.uint(1), Cl.principal(address1), Cl.uint(0)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(304)); // ERR-INVALID-AMOUNT
    });
  });

  describe("Read-Only Functions", () => {
    
    beforeEach(() => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );

      simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(300000)],
        address1
      );
    });

    it("retrieves project escrow details", () => {
      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-project-escrow",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).not.toBeNone();
    });

    it("returns none for non-existent project", () => {
      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-project-escrow",
        [Cl.uint(999)],
        address1
      );
      
      expect(result).toBeNone();
    });

    it("retrieves milestone allocation", () => {
      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-milestone-allocation",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).not.toBeNone();
    });

    it("correctly identifies unreleased payments", () => {
      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "is-payment-released",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(false);
    });

    it("returns zero for non-existent project balance", () => {
      const { result } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(999)],
        address1
      );
      
      expect(result).toBeUint(0);
    });
  });

  describe("Edge Cases and Integration", () => {
    
    it("handles complete workflow: deposit -> allocate -> release", () => {
      // Deposit
      const { result: depositResult } = simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );
      expect(depositResult).toBeOk(Cl.bool(true));

      // Allocate
      const { result: allocateResult } = simnet.callPublicFn(
        "payment-escrow",
        "allocate-to-milestone",
        [Cl.uint(1), Cl.uint(1), Cl.uint(300000)],
        address1
      );
      expect(allocateResult).toBeOk(Cl.bool(true));

      // Release
      const { result: releaseResult } = simnet.callPublicFn(
        "payment-escrow",
        "release-payment",
        [Cl.uint(1), Cl.uint(1), Cl.principal(address2)],
        address1
      );
      expect(releaseResult).toBeOk(Cl.bool(true));

      // Verify
      const { result: isReleased } = simnet.callReadOnlyFn(
        "payment-escrow",
        "is-payment-released",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      expect(isReleased).toBeBool(true);
    });

    it("maintains isolation between projects", () => {
      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(1), Cl.uint(1000000)],
        address1
      );

      simnet.callPublicFn(
        "payment-escrow",
        "deposit-funds",
        [Cl.uint(2), Cl.uint(2000000)],
        address1
      );

      const { result: balance1 } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(1)],
        address1
      );
      expect(balance1).toBeUint(1000000);

      const { result: balance2 } = simnet.callReadOnlyFn(
        "payment-escrow",
        "get-available-balance",
        [Cl.uint(2)],
        address1
      );
      expect(balance2).toBeUint(2000000);
    });
  });
});
