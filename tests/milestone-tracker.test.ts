
import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const address1 = accounts.get("wallet_1")!;
const address2 = accounts.get("wallet_2")!;
const address3 = accounts.get("wallet_3")!;

/**
 * Milestone Tracker Contract Test Suite
 * 
 * Tests cover:
 * - Milestone creation with validation
 * - Status updates and transitions
 * - Milestone submission workflow
 * - Completion and rejection processes
 * - Resubmission after rejection
 * - Read-only functions
 * - Edge cases and error handling
 */

describe("Milestone Tracker Contract", () => {
  
  beforeEach(() => {
    simnet.setEpoch("3.0");
  });

  describe("Milestone Creation", () => {
    
    it("successfully creates a milestone with valid inputs", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Foundation Complete"),
          Cl.stringUtf8("Concrete foundation poured and cured, ready for next phase"),
          Cl.uint(200000)
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.uint(1));
    });

    it("increments milestone ID for multiple milestones in same project", () => {
      // Create first milestone
      const { result: result1 } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Milestone 1"),
          Cl.stringUtf8("First milestone"),
          Cl.uint(100000)
        ],
        address1
      );
      expect(result1).toBeOk(Cl.uint(1));

      // Create second milestone
      const { result: result2 } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Milestone 2"),
          Cl.stringUtf8("Second milestone"),
          Cl.uint(150000)
        ],
        address1
      );
      expect(result2).toBeOk(Cl.uint(2));

      // Verify next milestone ID
      const { result: nextId } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-next-milestone-id",
        [Cl.uint(1)],
        address1
      );
      expect(nextId).toBeUint(3);
    });

    it("handles milestone IDs independently for different projects", () => {
      // Create milestone in project 1
      const { result: result1 } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Project 1 Milestone"),
          Cl.stringUtf8("First project milestone"),
          Cl.uint(100000)
        ],
        address1
      );
      expect(result1).toBeOk(Cl.uint(1));

      // Create milestone in project 2
      const { result: result2 } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(2),
          Cl.stringUtf8("Project 2 Milestone"),
          Cl.stringUtf8("Second project milestone"),
          Cl.uint(150000)
        ],
        address1
      );
      expect(result2).toBeOk(Cl.uint(1)); // Should also be 1 (independent counter)
    });

    it("rejects milestone with empty title", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8(""),
          Cl.stringUtf8("Valid description"),
          Cl.uint(100000)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(203)); // ERR-INVALID-TITLE
    });

    it("rejects milestone with empty description", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Valid Title"),
          Cl.stringUtf8(""),
          Cl.uint(100000)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(204)); // ERR-INVALID-DESCRIPTION
    });

    it("rejects milestone with zero payment", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Valid Title"),
          Cl.stringUtf8("Valid description"),
          Cl.uint(0)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(205)); // ERR-INVALID-PAYMENT
    });

    it("sets initial milestone status to PENDING", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Test description"),
          Cl.uint(100000)
        ],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone-status",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeSome(Cl.uint(1)); // STATUS-PENDING
    });
  });

  describe("Status Updates", () => {
    
    beforeEach(() => {
      // Create a milestone before each test
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Test milestone for status updates"),
          Cl.uint(100000)
        ],
        address1
      );
    });

    it("successfully updates milestone status to IN-PROGRESS", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "update-milestone-status",
        [Cl.uint(1), Cl.uint(1), Cl.uint(2)], // STATUS-IN-PROGRESS
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("reflects status change in milestone data", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "update-milestone-status",
        [Cl.uint(1), Cl.uint(1), Cl.uint(2)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone-status",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeSome(Cl.uint(2)); // STATUS-IN-PROGRESS
    });

    it("rejects invalid status value", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "update-milestone-status",
        [Cl.uint(1), Cl.uint(1), Cl.uint(99)], // Invalid status
        address1
      );
      
      expect(result).toBeErr(Cl.uint(206)); // ERR-INVALID-STATUS
    });

    it("rejects status update for non-existent milestone", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "update-milestone-status",
        [Cl.uint(1), Cl.uint(999), Cl.uint(2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(201)); // ERR-MILESTONE-NOT-FOUND
    });
  });

  describe("Milestone Submission", () => {
    
    beforeEach(() => {
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Test milestone for submission"),
          Cl.uint(100000)
        ],
        address1
      );
    });

    it("successfully submits milestone with evidence", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("changes status to SUBMITTED after submission", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "is-milestone-submitted",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });

    it("rejects submission with empty evidence", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("")
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(210)); // ERR-INVALID-EVIDENCE
    });

    it("rejects double submission of same milestone", () => {
      // First submission
      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );

      // Second submission attempt
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmYyy456")
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(207)); // ERR-MILESTONE-ALREADY-SUBMITTED
    });

    it("rejects submission of non-existent milestone", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(999),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(201)); // ERR-MILESTONE-NOT-FOUND
    });
  });

  describe("Milestone Completion", () => {
    
    beforeEach(() => {
      // Create and submit milestone
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Test milestone for completion"),
          Cl.uint(100000)
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );
    });

    it("successfully completes submitted milestone", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "complete-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.some(Cl.stringUtf8("Work verified and approved"))
        ],
        address2
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("changes status to COMPLETED after completion", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "complete-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.none()
        ],
        address2
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "is-milestone-completed",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });

    it("records completion history", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "complete-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.some(Cl.stringUtf8("Completion notes"))
        ],
        address2
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone-completion-history",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).not.toBeNone();
    });

    it("rejects completion of non-submitted milestone", () => {
      // Create new milestone without submitting
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Unsubmitted Milestone"),
          Cl.stringUtf8("This milestone is not submitted"),
          Cl.uint(50000)
        ],
        address1
      );

      // Try to complete without submission
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "complete-milestone",
        [
          Cl.uint(1),
          Cl.uint(2),
          Cl.none()
        ],
        address2
      );
      
      expect(result).toBeErr(Cl.uint(208)); // ERR-MILESTONE-NOT-SUBMITTED
    });

    it("accepts completion without notes", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "complete-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.none() // No notes
        ],
        address2
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Milestone Rejection", () => {
    
    beforeEach(() => {
      // Create and submit milestone
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Test milestone for rejection"),
          Cl.uint(100000)
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );
    });

    it("successfully rejects submitted milestone with notes", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "reject-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("Foundation cracks detected, needs repairs")
        ],
        address2
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("changes status to REJECTED after rejection", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "reject-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("Issues found")
        ],
        address2
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone-status",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeSome(Cl.uint(5)); // STATUS-REJECTED
    });

    it("rejects milestone rejection without notes", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "reject-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("")
        ],
        address2
      );
      
      expect(result).toBeErr(Cl.uint(210)); // ERR-INVALID-EVIDENCE
    });

    it("rejects rejection of non-submitted milestone", () => {
      // Create new milestone without submitting
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Unsubmitted Milestone"),
          Cl.stringUtf8("This milestone is not submitted"),
          Cl.uint(50000)
        ],
        address1
      );

      // Try to reject without submission
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "reject-milestone",
        [
          Cl.uint(1),
          Cl.uint(2),
          Cl.stringUtf8("Cannot reject unsubmitted work")
        ],
        address2
      );
      
      expect(result).toBeErr(Cl.uint(208)); // ERR-MILESTONE-NOT-SUBMITTED
    });
  });

  describe("Milestone Resubmission", () => {
    
    beforeEach(() => {
      // Create, submit, and reject milestone
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Test milestone for resubmission"),
          Cl.uint(100000)
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "reject-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("Needs corrections")
        ],
        address2
      );
    });

    it("successfully resubmits rejected milestone", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "resubmit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmYyy456")
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("changes status back to SUBMITTED after resubmission", () => {
      simnet.callPublicFn(
        "milestone-tracker",
        "resubmit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmYyy456")
        ],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "is-milestone-submitted",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });

    it("rejects resubmission of non-rejected milestone", () => {
      // Create and submit new milestone
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Another Milestone"),
          Cl.stringUtf8("Not rejected"),
          Cl.uint(50000)
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(2),
          Cl.stringUtf8("ipfs://QmZzz789")
        ],
        address1
      );

      // Try to resubmit (but it's not rejected)
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "resubmit-milestone",
        [
          Cl.uint(1),
          Cl.uint(2),
          Cl.stringUtf8("ipfs://QmAaa000")
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(206)); // ERR-INVALID-STATUS
    });

    it("rejects resubmission with empty evidence", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "resubmit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("")
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(210)); // ERR-INVALID-EVIDENCE
    });
  });

  describe("Read-Only Functions", () => {
    
    beforeEach(() => {
      // Create and submit milestone
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Test Milestone"),
          Cl.stringUtf8("Comprehensive test milestone"),
          Cl.uint(200000)
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmXxx123")
        ],
        address1
      );
    });

    it("retrieves milestone details", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).not.toBeNone();
    });

    it("returns none for non-existent milestone", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone",
        [Cl.uint(1), Cl.uint(999)],
        address1
      );
      
      expect(result).toBeNone();
    });

    it("correctly identifies submitted milestones", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "is-milestone-submitted",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });

    it("correctly identifies non-completed milestones", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "is-milestone-completed",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(false);
    });

    it("returns correct milestone status", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone-status",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      
      expect(result).toBeSome(Cl.uint(3)); // STATUS-SUBMITTED
    });

    it("returns next milestone ID correctly", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-next-milestone-id",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeUint(2);
    });

    it("returns default next milestone ID for project without milestones", () => {
      const { result } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-next-milestone-id",
        [Cl.uint(999)],
        address1
      );
      
      expect(result).toBeUint(1);
    });
  });

  describe("Edge Cases and Workflows", () => {
    
    it("handles complete workflow: create -> submit -> reject -> resubmit -> complete", () => {
      // Create
      const { result: createResult } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Full Workflow Milestone"),
          Cl.stringUtf8("Testing complete workflow"),
          Cl.uint(100000)
        ],
        address1
      );
      expect(createResult).toBeOk(Cl.uint(1));

      // Submit
      const { result: submitResult } = simnet.callPublicFn(
        "milestone-tracker",
        "submit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmFirst")
        ],
        address1
      );
      expect(submitResult).toBeOk(Cl.bool(true));

      // Reject
      const { result: rejectResult } = simnet.callPublicFn(
        "milestone-tracker",
        "reject-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("Needs improvements")
        ],
        address2
      );
      expect(rejectResult).toBeOk(Cl.bool(true));

      // Resubmit
      const { result: resubmitResult } = simnet.callPublicFn(
        "milestone-tracker",
        "resubmit-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.stringUtf8("ipfs://QmSecond")
        ],
        address1
      );
      expect(resubmitResult).toBeOk(Cl.bool(true));

      // Complete
      const { result: completeResult } = simnet.callPublicFn(
        "milestone-tracker",
        "complete-milestone",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.some(Cl.stringUtf8("Now approved"))
        ],
        address2
      );
      expect(completeResult).toBeOk(Cl.bool(true));

      // Verify final status
      const { result: statusResult } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "is-milestone-completed",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      expect(statusResult).toBeBool(true);
    });

    it("handles minimum valid values", () => {
      const { result } = simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("A"),
          Cl.stringUtf8("B"),
          Cl.uint(1)
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.uint(1));
    });

    it("maintains isolation between projects", () => {
      // Create milestones in different projects
      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(1),
          Cl.stringUtf8("Project 1 Milestone"),
          Cl.stringUtf8("Description"),
          Cl.uint(100000)
        ],
        address1
      );

      simnet.callPublicFn(
        "milestone-tracker",
        "create-milestone",
        [
          Cl.uint(2),
          Cl.stringUtf8("Project 2 Milestone"),
          Cl.stringUtf8("Description"),
          Cl.uint(100000)
        ],
        address1
      );

      // Milestone 1 in project 1 should exist
      const { result: p1m1 } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone",
        [Cl.uint(1), Cl.uint(1)],
        address1
      );
      expect(p1m1).not.toBeNone();

      // Milestone 1 in project 2 should exist
      const { result: p2m1 } = simnet.callReadOnlyFn(
        "milestone-tracker",
        "get-milestone",
        [Cl.uint(2), Cl.uint(1)],
        address1
      );
      expect(p2m1).not.toBeNone();

      // But they should be different milestones
      // Project 1 milestone 1 should not exist in project 2's context
    });
  });
});
