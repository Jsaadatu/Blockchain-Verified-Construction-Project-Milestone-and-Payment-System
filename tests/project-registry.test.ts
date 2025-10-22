
import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const address1 = accounts.get("wallet_1")!;
const address2 = accounts.get("wallet_2")!;
const address3 = accounts.get("wallet_3")!;
const address4 = accounts.get("wallet_4")!;

/**
 * Project Registry Contract Test Suite
 * 
 * Tests cover:
 * - Project registration with various inputs
 * - Participant management (contractor, verifiers)
 * - Access control and authorization
 * - Project status updates
 * - Read-only functions
 * - Edge cases and error handling
 */

describe("Project Registry Contract", () => {
  
  beforeEach(() => {
    // Reset simnet state before each test
    simnet.setEpoch("3.0");
  });

  describe("Project Registration", () => {
    
    it("successfully registers a new project with valid inputs", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Downtown Office Building"),
          Cl.stringUtf8("Construction of 10-story office building with modern amenities"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.uint(1));
    });

    it("increments project ID for multiple projects", () => {
      // Register first project
      const { result: result1 } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Project One"),
          Cl.stringUtf8("First project description"),
          Cl.uint(500000),
          Cl.uint(90)
        ],
        address1
      );
      expect(result1).toBeOk(Cl.uint(1));

      // Register second project
      const { result: result2 } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Project Two"),
          Cl.stringUtf8("Second project description"),
          Cl.uint(750000),
          Cl.uint(120)
        ],
        address2
      );
      expect(result2).toBeOk(Cl.uint(2));

      // Verify next project ID
      const { result: nextId } = simnet.callReadOnlyFn(
        "project-registry",
        "get-next-project-id",
        [],
        address1
      );
      expect(nextId).toBeUint(3);
    });

    it("rejects project with empty title", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8(""),
          Cl.stringUtf8("Valid description"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(103)); // ERR-INVALID-TITLE
    });

    it("handles title at maximum length boundary", () => {
      const maxLengthTitle = "A".repeat(100);
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8(maxLengthTitle),
          Cl.stringUtf8("Valid description"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
      
      // Should succeed at exactly 100 characters
      expect(result).toBeOk(Cl.uint(1));
    });

    it("rejects project with empty description", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Valid Title"),
          Cl.stringUtf8(""),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(103)); // ERR-INVALID-TITLE (description validation uses same error)
    });

    it("rejects project with zero budget", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Valid Title"),
          Cl.stringUtf8("Valid description"),
          Cl.uint(0),
          Cl.uint(180)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(104)); // ERR-INVALID-BUDGET
    });

    it("rejects project with zero duration", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Valid Title"),
          Cl.stringUtf8("Valid description"),
          Cl.uint(1000000),
          Cl.uint(0)
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(105)); // ERR-INVALID-DURATION
    });

    it("rejects project with duration exceeding maximum", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Valid Title"),
          Cl.stringUtf8("Valid description"),
          Cl.uint(1000000),
          Cl.uint(3651) // Exceeds MAX_DURATION of 3650
        ],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(105)); // ERR-INVALID-DURATION
    });

    it("sets correct project owner to transaction sender", () => {
      // Register project
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Test Project"),
          Cl.stringUtf8("Test description"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );

      // Verify owner
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-owner",
        [Cl.uint(1), Cl.principal(address1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });
  });

  describe("Contractor Assignment", () => {
    
    beforeEach(() => {
      // Register a project before each test
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Test Project"),
          Cl.stringUtf8("Test project for contractor assignment"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
    });

    it("successfully assigns contractor to project", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("adds contractor to project participants", () => {
      // Assign contractor
      simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Verify contractor role
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-participant-role",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeSome(Cl.tuple({ role: Cl.uint(2) })); // ROLE-CONTRACTOR = 2
    });

    it("rejects contractor assignment by non-owner", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address3)],
        address2 // Not the owner
      );
      
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });

    it("rejects contractor assignment for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(999), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(101)); // ERR-PROJECT-NOT-FOUND
    });

    it("rejects assignment of already participating contractor", () => {
      // Assign contractor first time
      simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Try to assign same contractor again
      const { result } = simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(107)); // ERR-ALREADY-PARTICIPANT
    });

    it("rejects contractor assignment when project owner is specified", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address1)], // address1 is already the owner
        address1
      );
      
      expect(result).toBeErr(Cl.uint(107)); // ERR-ALREADY-PARTICIPANT
    });
  });

  describe("Verifier Management", () => {
    
    beforeEach(() => {
      // Register a project before each test
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Test Project"),
          Cl.stringUtf8("Test project for verifier management"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
    });

    it("successfully adds verifier to project", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("adds verifier to participant list with correct role", () => {
      // Add verifier
      simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Verify role
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-participant-role",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeSome(Cl.tuple({ role: Cl.uint(3) })); // ROLE-VERIFIER = 3
    });

    it("successfully adds multiple verifiers", () => {
      // Add first verifier
      simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Add second verifier
      simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address3)],
        address1
      );

      // Verify both verifiers
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-verifiers",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeSome(
        Cl.tuple({
          verifiers: Cl.list([Cl.principal(address2), Cl.principal(address3)])
        })
      );
    });

    it("rejects verifier addition by non-owner", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address3)],
        address2 // Not the owner
      );
      
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });

    it("rejects verifier addition for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(999), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(101)); // ERR-PROJECT-NOT-FOUND
    });

    it("rejects adding already participating verifier", () => {
      // Add verifier first time
      simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Try to add same verifier again
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(107)); // ERR-ALREADY-PARTICIPANT
    });

    it("rejects adding project owner as verifier", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address1)], // address1 is the owner
        address1
      );
      
      expect(result).toBeErr(Cl.uint(107)); // ERR-ALREADY-PARTICIPANT
    });

    it("rejects adding contractor as verifier", () => {
      // First assign contractor
      simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Try to add same address as verifier
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(107)); // ERR-ALREADY-PARTICIPANT
    });
  });

  describe("Project Status Updates", () => {
    
    beforeEach(() => {
      // Register a project before each test
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Test Project"),
          Cl.stringUtf8("Test project for status updates"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );
    });

    it("successfully updates project status to completed", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(2)], // STATUS-COMPLETED = 2
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("successfully updates project status to cancelled", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(3)], // STATUS-CANCELLED = 3
        address1
      );
      
      expect(result).toBeOk(Cl.bool(true));
    });

    it("reflects status change in project data", () => {
      // Update status to completed
      simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(2)],
        address1
      );

      // Verify project is not active
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-active",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(false);
    });

    it("rejects status update by non-owner", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(2)],
        address2 // Not the owner
      );
      
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });

    it("rejects status update for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(999), Cl.uint(2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(101)); // ERR-PROJECT-NOT-FOUND
    });

    it("rejects invalid status value", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(99)], // Invalid status
        address1
      );
      
      expect(result).toBeErr(Cl.uint(109)); // ERR-INVALID-STATUS
    });

    it("prevents contractor assignment to non-active project", () => {
      // Update project status to completed
      simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(2)],
        address1
      );

      // Try to assign contractor
      const { result } = simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(110)); // ERR-PROJECT-NOT-ACTIVE
    });

    it("prevents verifier addition to non-active project", () => {
      // Update project status to cancelled
      simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(1), Cl.uint(3)],
        address1
      );

      // Try to add verifier
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(110)); // ERR-PROJECT-NOT-ACTIVE
    });
  });

  describe("Read-Only Functions", () => {
    
    beforeEach(() => {
      // Register a project and set up participants
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Test Project"),
          Cl.stringUtf8("Comprehensive test project"),
          Cl.uint(2000000),
          Cl.uint(365)
        ],
        address1
      );

      simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address3)],
        address1
      );
    });

    it("retrieves complete project details", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(1)],
        address1
      );
      
      // Verify project data is returned (not none)
      expect(result).not.toBeNone();
    });

    it("returns none for non-existent project", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(999)],
        address1
      );
      
      expect(result).toBeNone();
    });

    it("correctly identifies project owner", () => {
      const { result: ownerCheck } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-owner",
        [Cl.uint(1), Cl.principal(address1)],
        address1
      );
      expect(ownerCheck).toBeBool(true);

      const { result: nonOwnerCheck } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-owner",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      expect(nonOwnerCheck).toBeBool(false);
    });

    it("correctly identifies active projects", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-active",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeBool(true);
    });

    it("retrieves participant roles correctly", () => {
      // Check owner role
      const { result: ownerRole } = simnet.callReadOnlyFn(
        "project-registry",
        "get-participant-role",
        [Cl.uint(1), Cl.principal(address1)],
        address1
      );
      expect(ownerRole).toBeSome(Cl.tuple({ role: Cl.uint(1) })); // ROLE-OWNER

      // Check contractor role
      const { result: contractorRole } = simnet.callReadOnlyFn(
        "project-registry",
        "get-participant-role",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      expect(contractorRole).toBeSome(Cl.tuple({ role: Cl.uint(2) })); // ROLE-CONTRACTOR

      // Check verifier role
      const { result: verifierRole } = simnet.callReadOnlyFn(
        "project-registry",
        "get-participant-role",
        [Cl.uint(1), Cl.principal(address3)],
        address1
      );
      expect(verifierRole).toBeSome(Cl.tuple({ role: Cl.uint(3) })); // ROLE-VERIFIER
    });

    it("returns none for non-participant", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-participant-role",
        [Cl.uint(1), Cl.principal(address4)],
        address1
      );
      
      expect(result).toBeNone();
    });

    it("retrieves project verifiers list", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-verifiers",
        [Cl.uint(1)],
        address1
      );
      
      expect(result).toBeSome(
        Cl.tuple({
          verifiers: Cl.list([Cl.principal(address3)])
        })
      );
    });

    it("returns current next project ID", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-next-project-id",
        [],
        address1
      );
      
      expect(result).toBeUint(2); // Should be 2 since one project was registered
    });
  });

  describe("Edge Cases and Security", () => {
    
    it("handles minimum valid values correctly", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("A"), // Minimum length title
          Cl.stringUtf8("B"), // Minimum length description
          Cl.uint(1), // Minimum budget
          Cl.uint(1) // Minimum duration
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.uint(1));
    });

    it("handles maximum valid duration", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Long Project"),
          Cl.stringUtf8("Project with maximum duration"),
          Cl.uint(1000000),
          Cl.uint(3650) // Maximum duration (10 years)
        ],
        address1
      );
      
      expect(result).toBeOk(Cl.uint(1));
    });

    it("maintains isolation between different projects", () => {
      // Register two projects by different owners
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Project 1"),
          Cl.stringUtf8("First project"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );

      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Project 2"),
          Cl.stringUtf8("Second project"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address2
      );

      // Owner of project 1 should not be able to modify project 2
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project-status",
        [Cl.uint(2), Cl.uint(2)],
        address1 // Trying to modify project 2
      );
      
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });

    it("prevents duplicate roles within the same project", () => {
      // Register project
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Test Project"),
          Cl.stringUtf8("Test description"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );

      // Assign contractor
      simnet.callPublicFn(
        "project-registry",
        "assign-contractor",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      // Try to add contractor as verifier (should fail)
      const { result } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      expect(result).toBeErr(Cl.uint(107)); // ERR-ALREADY-PARTICIPANT
    });

    it("allows same address to participate in multiple projects", () => {
      // Register first project
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Project 1"),
          Cl.stringUtf8("First project"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address1
      );

      // Register second project
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringUtf8("Project 2"),
          Cl.stringUtf8("Second project"),
          Cl.uint(1000000),
          Cl.uint(180)
        ],
        address2
      );

      // Add address3 as verifier to both projects
      const { result: result1 } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(1), Cl.principal(address3)],
        address1
      );
      expect(result1).toBeOk(Cl.bool(true));

      const { result: result2 } = simnet.callPublicFn(
        "project-registry",
        "add-verifier",
        [Cl.uint(2), Cl.principal(address3)],
        address2
      );
      expect(result2).toBeOk(Cl.bool(true));
    });
  });
});
