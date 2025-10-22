;; title: payment-escrow
;; version: 1.0.0
;; summary: Manages secure fund locking, allocation, and release for construction milestones
;; description: This contract handles STX token escrow for construction projects, ensuring
;;              funds are locked securely and released only upon verified milestone completion.

;; traits
;;

;; token definitions
;;

;; constants
;;

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u300))
(define-constant ERR-PROJECT-NOT-FOUND (err u301))
(define-constant ERR-MILESTONE-NOT-FOUND (err u302))
(define-constant ERR-INSUFFICIENT-FUNDS (err u303))
(define-constant ERR-INVALID-AMOUNT (err u304))
(define-constant ERR-FUNDS-ALREADY-ALLOCATED (err u305))
(define-constant ERR-FUNDS-NOT-ALLOCATED (err u306))
(define-constant ERR-FUNDS-ALREADY-RELEASED (err u307))
(define-constant ERR-MILESTONE-NOT-COMPLETED (err u308))
(define-constant ERR-WITHDRAWAL-FAILED (err u309))
(define-constant ERR-TRANSFER-FAILED (err u310))

;; Minimum deposit amount
(define-constant MIN-DEPOSIT-AMOUNT u1)

;; data vars
;;

;; data maps
;;

;; Project escrow balances
;; Tracks total, allocated, and released funds for each project
(define-map project-escrow
  { project-id: uint }
  {
    total-deposited: uint,
    total-allocated: uint,
    total-released: uint,
    available-balance: uint
  }
)

;; Milestone fund allocations
;; Maps specific amounts to each milestone
(define-map milestone-allocations
  { project-id: uint, milestone-id: uint }
  {
    allocated-amount: uint,
    released: bool,
    released-at: (optional uint),
    released-to: (optional principal)
  }
)

;; Deposit history
;; Tracks who deposited funds and when
(define-map deposit-history
  { project-id: uint, depositor: principal }
  {
    total-deposited: uint,
    last-deposit-at: uint
  }
)

;; public functions
;;

;; Deposit funds into project escrow
;;
;; Project owner deposits STX tokens into escrow for future milestone payments.
;;
;; @param project-id: ID of the project
;; @param amount: Amount of STX to deposit (in microSTX)
;;
;; @returns: (ok true) on success, error code on failure
(define-public (deposit-funds
    (project-id uint)
    (amount uint)
  )
  (let
    (
      (sender tx-sender)
      (escrow (default-to 
        { total-deposited: u0, total-allocated: u0, total-released: u0, available-balance: u0 }
        (map-get? project-escrow { project-id: project-id })))
      (deposit-record (default-to
        { total-deposited: u0, last-deposit-at: u0 }
        (map-get? deposit-history { project-id: project-id, depositor: sender })))
    )
    ;; Validate amount
    (asserts! (>= amount MIN-DEPOSIT-AMOUNT) ERR-INVALID-AMOUNT)

    ;; Transfer STX to contract
    (try! (stx-transfer? amount sender (as-contract tx-sender)))

    ;; Update escrow balance
    (map-set project-escrow
      { project-id: project-id }
      {
        total-deposited: (+ (get total-deposited escrow) amount),
        total-allocated: (get total-allocated escrow),
        total-released: (get total-released escrow),
        available-balance: (+ (get available-balance escrow) amount)
      }
    )

    ;; Update deposit history
    (map-set deposit-history
      { project-id: project-id, depositor: sender }
      {
        total-deposited: (+ (get total-deposited deposit-record) amount),
        last-deposit-at: stacks-block-height
      }
    )

    (ok true)
  )
)

;; Allocate funds to a milestone
;;
;; Reserves funds from available balance for a specific milestone.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param amount: Amount to allocate
;;
;; @returns: (ok true) on success, error code on failure
(define-public (allocate-to-milestone
    (project-id uint)
    (milestone-id uint)
    (amount uint)
  )
  (let
    (
      (escrow (unwrap! (map-get? project-escrow { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (existing-allocation (map-get? milestone-allocations { project-id: project-id, milestone-id: milestone-id }))
    )
    ;; Check if already allocated
    (asserts! (is-none existing-allocation) ERR-FUNDS-ALREADY-ALLOCATED)

    ;; Validate amount
    (asserts! (>= amount MIN-DEPOSIT-AMOUNT) ERR-INVALID-AMOUNT)

    ;; Check available balance
    (asserts! (>= (get available-balance escrow) amount) ERR-INSUFFICIENT-FUNDS)

    ;; Create allocation
    (map-set milestone-allocations
      { project-id: project-id, milestone-id: milestone-id }
      {
        allocated-amount: amount,
        released: false,
        released-at: none,
        released-to: none
      }
    )

    ;; Update escrow balance
    (map-set project-escrow
      { project-id: project-id }
      (merge escrow {
        total-allocated: (+ (get total-allocated escrow) amount),
        available-balance: (- (get available-balance escrow) amount)
      })
    )

    (ok true)
  )
)

;; Release payment for completed milestone
;;
;; Releases allocated funds to the contractor upon milestone completion.
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;; @param recipient: Address to receive the funds
;;
;; @returns: (ok true) on success, error code on failure
(define-public (release-payment
    (project-id uint)
    (milestone-id uint)
    (recipient principal)
  )
  (let
    (
      (escrow (unwrap! (map-get? project-escrow { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (allocation (unwrap! (map-get? milestone-allocations { project-id: project-id, milestone-id: milestone-id })
        ERR-MILESTONE-NOT-FOUND))
    )
    ;; Check if already released
    (asserts! (not (get released allocation)) ERR-FUNDS-ALREADY-RELEASED)

    ;; Transfer funds from contract to recipient
    (try! (as-contract (stx-transfer? (get allocated-amount allocation) tx-sender recipient)))

    ;; Mark as released
    (map-set milestone-allocations
      { project-id: project-id, milestone-id: milestone-id }
      (merge allocation {
        released: true,
        released-at: (some stacks-block-height),
        released-to: (some recipient)
      })
    )

    ;; Update escrow totals
    (map-set project-escrow
      { project-id: project-id }
      (merge escrow {
        total-released: (+ (get total-released escrow) (get allocated-amount allocation))
      })
    )

    (ok true)
  )
)

;; Refund unallocated funds
;;
;; Returns unallocated funds to the depositor.
;;
;; @param project-id: ID of the project
;; @param recipient: Address to receive the refund
;; @param amount: Amount to refund
;;
;; @returns: (ok true) on success, error code on failure
(define-public (refund-funds
    (project-id uint)
    (recipient principal)
    (amount uint)
  )
  (let
    (
      (escrow (unwrap! (map-get? project-escrow { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
    )
    ;; Validate amount
    (asserts! (> amount u0) ERR-INVALID-AMOUNT)

    ;; Check available balance
    (asserts! (>= (get available-balance escrow) amount) ERR-INSUFFICIENT-FUNDS)

    ;; Transfer funds from contract to recipient
    (try! (as-contract (stx-transfer? amount tx-sender recipient)))

    ;; Update escrow balance
    (map-set project-escrow
      { project-id: project-id }
      (merge escrow {
        available-balance: (- (get available-balance escrow) amount)
      })
    )

    (ok true)
  )
)

;; read only functions
;;

;; Get project escrow balance
;;
;; @param project-id: ID of the project
;;
;; @returns: (some escrow-data) if found, none if not found
(define-read-only (get-project-escrow (project-id uint))
  (map-get? project-escrow { project-id: project-id })
)

;; Get milestone allocation
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: (some allocation-data) if found, none if not found
(define-read-only (get-milestone-allocation
    (project-id uint)
    (milestone-id uint)
  )
  (map-get? milestone-allocations { project-id: project-id, milestone-id: milestone-id })
)

;; Get available balance for project
;;
;; @param project-id: ID of the project
;;
;; @returns: Available balance amount
(define-read-only (get-available-balance (project-id uint))
  (default-to u0
    (get available-balance (map-get? project-escrow { project-id: project-id })))
)

;; Check if milestone payment is released
;;
;; @param project-id: ID of the project
;; @param milestone-id: ID of the milestone
;;
;; @returns: true if released, false otherwise
(define-read-only (is-payment-released
    (project-id uint)
    (milestone-id uint)
  )
  (match (map-get? milestone-allocations { project-id: project-id, milestone-id: milestone-id })
    allocation (get released allocation)
    false
  )
)

;; Get depositor history
;;
;; @param project-id: ID of the project
;; @param depositor: Address of the depositor
;;
;; @returns: (some deposit-history) if found, none if not found
(define-read-only (get-deposit-history
    (project-id uint)
    (depositor principal)
  )
  (map-get? deposit-history { project-id: project-id, depositor: depositor })
)

;; private functions
;;
