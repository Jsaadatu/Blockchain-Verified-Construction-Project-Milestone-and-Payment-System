import { describe, expect, it, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

const accounts = simnet.getAccounts();
const address1 = accounts.get('wallet_1')!;
const address2 = accounts.get('wallet_2')!;
const address3 = accounts.get('wallet_3')!;

describe('Verification System Contract', () => {
  beforeEach(() => { simnet.setEpoch('3.0'); });

  describe('Threshold Settings', () => {
    it('successfully sets verification threshold', () => {
      const { result } = simnet.callPublicFn('verification-system', 'set-verification-threshold', [Cl.uint(1), Cl.uint(3)], address1);
      expect(result).toBeOk(Cl.bool(true));
    });
    it('rejects zero threshold', () => {
      const { result } = simnet.callPublicFn('verification-system', 'set-verification-threshold', [Cl.uint(1), Cl.uint(0)], address1);
      expect(result).toBeErr(Cl.uint(407));
    });
  });

  describe('Submit Verification', () => {
    it('successfully submits approval', () => {
      const { result } = simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address1);
      expect(result).toBeOk(Cl.bool(true));
    });
    it('prevents double verification', () => {
      simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address1);
      const { result } = simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address1);
      expect(result).toBeErr(Cl.uint(403));
    });
  });

  describe('Finalize Verification', () => {
    beforeEach(() => { simnet.callPublicFn('verification-system', 'set-verification-threshold', [Cl.uint(1), Cl.uint(2)], address1); });
    it('successfully finalizes with sufficient approvals', () => {
      simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address1);
      simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address2);
      const { result } = simnet.callPublicFn('verification-system', 'finalize-verification', [Cl.uint(1), Cl.uint(1)], address3);
      expect(result).toBeOk(Cl.bool(true));
    });
    it('rejects finalization with insufficient approvals', () => {
      simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address1);
      const { result } = simnet.callPublicFn('verification-system', 'finalize-verification', [Cl.uint(1), Cl.uint(1)], address3);
      expect(result).toBeErr(Cl.uint(405));
    });
  });

  describe('Read-Only Functions', () => {
    it('retrieves verification status', () => {
      simnet.callPublicFn('verification-system', 'submit-verification', [Cl.uint(1), Cl.uint(1), Cl.bool(true), Cl.none()], address1);
      const { result } = simnet.callReadOnlyFn('verification-system', 'get-verification-status', [Cl.uint(1), Cl.uint(1)], address1);
      expect(result).not.toBeNone();
    });
    it('correctly identifies unverified milestones', () => {
      const { result } = simnet.callReadOnlyFn('verification-system', 'is-verified', [Cl.uint(1), Cl.uint(1)], address1);
      expect(result).toBeBool(false);
    });
  });
});
