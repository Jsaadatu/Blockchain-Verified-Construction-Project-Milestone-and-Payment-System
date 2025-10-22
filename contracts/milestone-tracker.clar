;; title: milestone-tracker
;; version: 1.0.0
;; summary: Manages construction project milestones, deliverables, and completion tracking
;; description: This contract handles milestone creation, status tracking, submission of
;;              completion evidence, and maintains a comprehensive history of milestone
;;              progress throughout the project lifecycle.

;; traits
;;

;; token definitions
;;

;; constants
;;

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u200))
(define-constant ERR-MILESTONE-NOT-FOUND (err u201))
(define-constant ERR-PROJECT-NOT-FOUND (err u202))
(define-constant ERR-INVALID-TITLE (err u203))
(define-constant ERR-INVALID-DESCRIPTION (err u204))
(define-constant ERR-INVALID-PAYMENT (err u205))
(define-constant ERR-INVALID-STATUS (err u206))
(define-constant ERR-MILESTONE-ALREADY-SUBMITTED (err u207))
(define-constant ERR-MILESTONE-NOT-SUBMITTED (err u208))
(define-constant ERR-MILESTONE-ALREADY-COMPLETED (err u209))
(define-constant ERR-INVALID-EVIDENCE (err u210))

;; Milestone status constants
(define-constant STATUS-PENDING u1)
(define-constant STATUS-IN-PROGRESS u2)
(define-constant STATUS-SUBMITTED u3)
(define-constant STATUS-COMPLETED u4)
(define-constant STATUS-REJECTED u5)

;; Validation constants
(define-constant MIN-TITLE-LENGTH u1)
(define-constant MAX-TITLE-LENGTH u100)
(define-constant MIN-DESCRIPTION-LENGTH u1)
(define-constant MAX-DESCRIPTION-LENGTH u500)
(define-constant MIN-PAYMENT-AMOUNT u1)
(define-constant MIN-EVIDENCE-LENGTH u1)
(define-constant MAX-EVIDENCE-LENGTH u200)

;; data vars
;;

;; Counter for generating unique milestone IDs within each project
(define-data-var next-milestone-id uint u1)

;; data maps
;;

;; Milestone data structure storing comprehensive milestone information
;; Composite key: { project-id, milestone-id } -> milestone details
(define-map milestones
  { project-id: uint, milestone-id: uint }
  {
    title: (string-utf8 100),
    description: (string-utf8 500),
    payment-amount: uint,
    status: uint,
    created-at: uint,
    submitted-at: (optional uint),
    completed-at: (optional uint),
    evidence-hash: (optional (string-utf8 200)),
    created-by: principal
  }
)

;; Counter for each project's milestones
;; Maps project-id -> next milestone ID for that project
(define-map project-milestone-counters
  { project-id: uint }
  { counter: uint }
)

;; Milestone completion history
;; Tracks who completed/approved each milestone
(define-map milestone-completion-history
  { project-id: uint, milestone-id: uint }
  {
    completed-by: principal,
    completion-notes: (optional (string-utf8 200))
  }
)

;; public functions
;;

;; Create a new milestone for a project
;;
;; Creates a milestone with the specified details and associates it with
;; a project. Only authorized users (project participants) should create milestones.
;;
;; @param project-id: ID of the project
;; @param title: Milestone title (1-100 characters)
;; @param description: Detailed milestone description (1-500 characters)
;; @param payment-amount: Payment amount in microSTX for this milestone
;;
;; @returns: (ok milestone-id) on success, error code on failure
(define-public (create-milestone
    (project-id uint)
    (title (string-utf8 100))
    (description (string-utf8 500))
    (payment-amount uint)
  )
  (let
    (
      (milestone-counter (default-to { counter: u1 } 
        (map-get? project-milestone-counters { project-id: project-id })))
      (milestone-id (get counter milestone-counter))
      (sender tx-sender)
    )
    ;; Validate inputs
    (asserts! (and
      (>= (len title) MIN-TITLE-LENGTH)
      (<= (len title) MAX-TITLE-LENGTH)
    ) ERR-INVALID-TITLE)
    (asserts! (and
      (>= (len description) MIN-DESCRIPTION-LENGTH)
      (<= (len description) MAX-DESCRIPTION-LENGTH)
    ) ERR-INVALID-DESCRIPTION)
    (asserts! (>= payment-amount MIN-PAYMENT-AMOUNT) ERR-INVALID-PAYMENT)

    ;; Create milestone record
    (map-set milestones
      { project-id: project-id, milestone-id: milestone-id }
      {
        title: title,
        description: description,
        payment-amount: payment-amount,
        status: STATUS-PENDING,
        created-at: stacks-block-height,
        submitted-at: none,
        completed-at: none,
        evidence-hash: none,
        created-by: sender
      }
    )

    ;; Update milestone counter for this project
    (map-set project-milestone-counters
      { project-id: project-id }
      { counter: (+ milestone-id u1) }
    )

    ;; Return success with milestone ID
    (ok milestone-id)
  )
)

;; Update milestone status
;;
;; Allows authorized users to update a milestone's status.
;; Valid status transitions should be enforced by the calling application.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param new-status: New status value (1-5)
;;
;; @returns: (ok true) on success, error code on failure
(define-public (update-milestone-status
    (project-id uint)
    (milestone-id uint)
    (new-status uint)
  )
  (let
    (
      (milestone (unwrap! (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
        ERR-MILESTONE-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Validate status is valid
    (asserts! (or
      (is-eq new-status STATUS-PENDING)
      (is-eq new-status STATUS-IN-PROGRESS)
      (is-eq new-status STATUS-SUBMITTED)
      (is-eq new-status STATUS-COMPLETED)
      (is-eq new-status STATUS-REJECTED)
    ) ERR-INVALID-STATUS)

    ;; Update milestone with new status
    (map-set milestones
      { project-id: project-id, milestone-id: milestone-id }
      (merge milestone { status: new-status })
    )

    (ok true)
  )
)

;; Submit milestone for verification
;;
;; Contractor submits a milestone as complete with evidence.
;; This changes the status to SUBMITTED and records the evidence hash.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param evidence-hash: Hash/link to completion evidence (e.g., IPFS hash)
;;
;; @returns: (ok true) on success, error code on failure
(define-public (submit-milestone
    (project-id uint)
    (milestone-id uint)
    (evidence-hash (string-utf8 200))
  )
  (let
    (
      (milestone (unwrap! (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
        ERR-MILESTONE-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Validate evidence hash
    (asserts! (and
      (>= (len evidence-hash) MIN-EVIDENCE-LENGTH)
      (<= (len evidence-hash) MAX-EVIDENCE-LENGTH)
    ) ERR-INVALID-EVIDENCE)

    ;; Check milestone is not already submitted or completed
    (asserts! (is-eq (get status milestone) STATUS-PENDING)
      ERR-MILESTONE-ALREADY-SUBMITTED)

    ;; Update milestone with submission details
    (map-set milestones
      { project-id: project-id, milestone-id: milestone-id }
      (merge milestone {
        status: STATUS-SUBMITTED,
        submitted-at: (some stacks-block-height),
        evidence-hash: (some evidence-hash)
      })
    )

    (ok true)
  )
)

;; Mark milestone as completed
;;
;; Authorized verifier marks a submitted milestone as completed.
;; This should trigger payment release in the payment-escrow contract.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param completion-notes: Optional notes about the completion
;;
;; @returns: (ok true) on success, error code on failure
(define-public (complete-milestone
    (project-id uint)
    (milestone-id uint)
    (completion-notes (optional (string-utf8 200)))
  )
  (let
    (
      (milestone (unwrap! (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
        ERR-MILESTONE-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Check milestone is submitted
    (asserts! (is-eq (get status milestone) STATUS-SUBMITTED)
      ERR-MILESTONE-NOT-SUBMITTED)

    ;; Update milestone status to completed
    (map-set milestones
      { project-id: project-id, milestone-id: milestone-id }
      (merge milestone {
        status: STATUS-COMPLETED,
        completed-at: (some stacks-block-height)
      })
    )

    ;; Record completion history
    (map-set milestone-completion-history
      { project-id: project-id, milestone-id: milestone-id }
      {
        completed-by: sender,
        completion-notes: completion-notes
      }
    )

    (ok true)
  )
)

;; Reject a submitted milestone
;;
;; Authorized verifier rejects a submitted milestone.
;; Milestone status is set to REJECTED and can be resubmitted after corrections.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param rejection-notes: Notes explaining the rejection
;;
;; @returns: (ok true) on success, error code on failure
(define-public (reject-milestone
    (project-id uint)
    (milestone-id uint)
    (rejection-notes (string-utf8 200))
  )
  (let
    (
      (milestone (unwrap! (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
        ERR-MILESTONE-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Check milestone is submitted
    (asserts! (is-eq (get status milestone) STATUS-SUBMITTED)
      ERR-MILESTONE-NOT-SUBMITTED)

    ;; Validate rejection notes
    (asserts! (and
      (>= (len rejection-notes) MIN-EVIDENCE-LENGTH)
      (<= (len rejection-notes) MAX-EVIDENCE-LENGTH)
    ) ERR-INVALID-EVIDENCE)

    ;; Update milestone status to rejected
    (map-set milestones
      { project-id: project-id, milestone-id: milestone-id }
      (merge milestone { status: STATUS-REJECTED })
    )

    ;; Record rejection in history
    (map-set milestone-completion-history
      { project-id: project-id, milestone-id: milestone-id }
      {
        completed-by: sender,
        completion-notes: (some rejection-notes)
      }
    )

    (ok true)
  )
)

;; Resubmit a rejected milestone
;;
;; After corrections, contractor can resubmit a rejected milestone.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param evidence-hash: New evidence hash after corrections
;;
;; @returns: (ok true) on success, error code on failure
(define-public (resubmit-milestone
    (project-id uint)
    (milestone-id uint)
    (evidence-hash (string-utf8 200))
  )
  (let
    (
      (milestone (unwrap! (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
        ERR-MILESTONE-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Check milestone is rejected
    (asserts! (is-eq (get status milestone) STATUS-REJECTED)
      ERR-INVALID-STATUS)

    ;; Validate evidence hash
    (asserts! (and
      (>= (len evidence-hash) MIN-EVIDENCE-LENGTH)
      (<= (len evidence-hash) MAX-EVIDENCE-LENGTH)
    ) ERR-INVALID-EVIDENCE)

    ;; Update milestone with new submission
    (map-set milestones
      { project-id: project-id, milestone-id: milestone-id }
      (merge milestone {
        status: STATUS-SUBMITTED,
        submitted-at: (some stacks-block-height),
        evidence-hash: (some evidence-hash)
      })
    )

    (ok true)
  )
)

;; read only functions
;;

;; Get milestone details
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: (some milestone-data) if found, none if not found
(define-read-only (get-milestone
    (project-id uint)
    (milestone-id uint)
  )
  (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
)

;; Get milestone completion history
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: (some history-data) if found, none if not found
(define-read-only (get-milestone-completion-history
    (project-id uint)
    (milestone-id uint)
  )
  (map-get? milestone-completion-history { project-id: project-id, milestone-id: milestone-id })
)

;; Get next milestone ID for a project
;;
;; @param project-id: ID of the project
;;
;; @returns: Next milestone ID that will be assigned
(define-read-only (get-next-milestone-id (project-id uint))
  (default-to u1
    (get counter (map-get? project-milestone-counters { project-id: project-id })))
)

;; Check if milestone is completed
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: true if milestone is completed, false otherwise
(define-read-only (is-milestone-completed
    (project-id uint)
    (milestone-id uint)
  )
  (match (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
    milestone (is-eq (get status milestone) STATUS-COMPLETED)
    false
  )
)

;; Check if milestone is submitted
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: true if milestone is submitted, false otherwise
(define-read-only (is-milestone-submitted
    (project-id uint)
    (milestone-id uint)
  )
  (match (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
    milestone (is-eq (get status milestone) STATUS-SUBMITTED)
    false
  )
)

;; Get milestone status
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: (some status) if milestone exists, none otherwise
(define-read-only (get-milestone-status
    (project-id uint)
    (milestone-id uint)
  )
  (match (map-get? milestones { project-id: project-id, milestone-id: milestone-id })
    milestone (some (get status milestone))
    none
  )
)

;; private functions
;;
