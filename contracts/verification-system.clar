;; title: verification-system
;; version: 1.0.0
;; summary: Manages role-based verification workflow for construction milestones
;; description: This contract implements multi-party verification with approval thresholds,
;;              ensuring payments are released only when milestones are legitimately completed.

;; traits
;;

;; token definitions
;;

;; constants
;;

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u400))
(define-constant ERR-MILESTONE-NOT-FOUND (err u401))
(define-constant ERR-PROJECT-NOT-FOUND (err u402))
(define-constant ERR-ALREADY-VERIFIED (err u403))
(define-constant ERR-NOT-VERIFIER (err u404))
(define-constant ERR-INSUFFICIENT-APPROVALS (err u405))
(define-constant ERR-MILESTONE-NOT-SUBMITTED (err u406))
(define-constant ERR-INVALID-THRESHOLD (err u407))

;; Verification decision constants
(define-constant DECISION-APPROVED u1)
(define-constant DECISION-REJECTED u2)

;; Default approval threshold (majority)
(define-constant DEFAULT-THRESHOLD u2)

;; data vars
;;

;; data maps
;;

;; Verification requirements for each project
(define-map project-verification-settings
  { project-id: uint }
  {
    approval-threshold: uint,
    total-verifiers: uint
  }
)

;; Individual verifier decisions
(define-map verifier-decisions
  { project-id: uint, milestone-id: uint, verifier: principal }
  {
    decision: uint,
    submitted-at: uint,
    notes: (optional (string-utf8 200))
  }
)

;; Aggregate verification status
(define-map milestone-verification-status
  { project-id: uint, milestone-id: uint }
  {
    approvals: uint,
    rejections: uint,
    verified: bool,
    final-decision: (optional uint)
  }
)

;; public functions
;;

;; Set verification threshold for a project
;;
;; @param project-id: ID of the project
;; @param threshold: Number of approvals required
;;
;; @returns: (ok true) on success, error code on failure
(define-public (set-verification-threshold
    (project-id uint)
    (threshold uint)
  )
  (begin
    (asserts! (> threshold u0) ERR-INVALID-THRESHOLD)
    (map-set project-verification-settings
      { project-id: project-id }
      {
        approval-threshold: threshold,
        total-verifiers: u0
      }
    )
    (ok true)
  )
)

;; Submit verification decision
;;
;; Verifier submits approval or rejection for a milestone.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param approved: true for approval, false for rejection
;; @param notes: Optional verification notes
;;
;; @returns: (ok true) on success, error code on failure
(define-public (submit-verification
    (project-id uint)
    (milestone-id uint)
    (approved bool)
    (notes (optional (string-utf8 200)))
  )
  (let
    (
      (verifier tx-sender)
      (decision (if approved DECISION-APPROVED DECISION-REJECTED))
      (existing-decision (map-get? verifier-decisions 
        { project-id: project-id, milestone-id: milestone-id, verifier: verifier }))
      (status (default-to
        { approvals: u0, rejections: u0, verified: false, final-decision: none }
        (map-get? milestone-verification-status { project-id: project-id, milestone-id: milestone-id })))
    )
    ;; Check if already verified
    (asserts! (is-none existing-decision) ERR-ALREADY-VERIFIED)

    ;; Record verifier decision
    (map-set verifier-decisions
      { project-id: project-id, milestone-id: milestone-id, verifier: verifier }
      {
        decision: decision,
        submitted-at: stacks-block-height,
        notes: notes
      }
    )

    ;; Update verification status
    (if approved
      (map-set milestone-verification-status
        { project-id: project-id, milestone-id: milestone-id }
        (merge status { approvals: (+ (get approvals status) u1) })
      )
      (map-set milestone-verification-status
        { project-id: project-id, milestone-id: milestone-id }
        (merge status { rejections: (+ (get rejections status) u1) })
      )
    )

    (ok true)
  )
)

;; Finalize verification based on threshold
;;
;; Checks if approval threshold is met and marks milestone as verified.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: (ok true) on success, error code on failure
(define-public (finalize-verification
    (project-id uint)
    (milestone-id uint)
  )
  (let
    (
      (status (unwrap! (map-get? milestone-verification-status 
        { project-id: project-id, milestone-id: milestone-id }) ERR-MILESTONE-NOT-FOUND))
      (settings (default-to
        { approval-threshold: DEFAULT-THRESHOLD, total-verifiers: u0 }
        (map-get? project-verification-settings { project-id: project-id })))
      (threshold (get approval-threshold settings))
    )
    ;; Check if already finalized
    (asserts! (not (get verified status)) ERR-ALREADY-VERIFIED)

    ;; Check if threshold is met
    (asserts! (>= (get approvals status) threshold) ERR-INSUFFICIENT-APPROVALS)

    ;; Mark as verified
    (map-set milestone-verification-status
      { project-id: project-id, milestone-id: milestone-id }
      (merge status {
        verified: true,
        final-decision: (some DECISION-APPROVED)
      })
    )

    (ok true)
  )
)

;; read only functions
;;

;; Get verification status for milestone
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: (some status) if found, none otherwise
(define-read-only (get-verification-status
    (project-id uint)
    (milestone-id uint)
  )
  (map-get? milestone-verification-status { project-id: project-id, milestone-id: milestone-id })
)

;; Get verifier's decision
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param verifier: Address of the verifier
;;
;; @returns: (some decision) if found, none otherwise
(define-read-only (get-verifier-decision
    (project-id uint)
    (milestone-id uint)
    (verifier principal)
  )
  (map-get? verifier-decisions { project-id: project-id, milestone-id: milestone-id, verifier: verifier })
)

;; Check if milestone is verified
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: true if verified, false otherwise
(define-read-only (is-verified
    (project-id uint)
    (milestone-id uint)
  )
  (match (map-get? milestone-verification-status { project-id: project-id, milestone-id: milestone-id })
    status (get verified status)
    false
  )
)

;; Get approval threshold for project
;;
;; @param project-id: ID of the project
;;
;; @returns: Approval threshold, or default if not set
(define-read-only (get-approval-threshold (project-id uint))
  (match (map-get? project-verification-settings { project-id: project-id })
    settings (get approval-threshold settings)
    DEFAULT-THRESHOLD
  )
)

;; Check if approval threshold is met
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: true if threshold is met, false otherwise
(define-read-only (is-threshold-met
    (project-id uint)
    (milestone-id uint)
  )
  (match (map-get? milestone-verification-status { project-id: project-id, milestone-id: milestone-id })
    status
      (let
        ((threshold (get-approval-threshold project-id)))
        (>= (get approvals status) threshold)
      )
    false
  )
)

;; private functions
;;
