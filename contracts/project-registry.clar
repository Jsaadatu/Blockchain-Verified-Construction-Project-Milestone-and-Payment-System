;; title: project-registry
;; version: 1.0.0
;; summary: Manages construction project registration, metadata, and participant roles
;; description: This contract handles the creation and management of construction projects,
;;              including project metadata storage, participant role management (owner, contractor,
;;              verifiers), and project status tracking throughout the project lifecycle.

;; traits
;;

;; token definitions
;;

;; constants
;;

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-PROJECT-NOT-FOUND (err u101))
(define-constant ERR-PROJECT-ALREADY-EXISTS (err u102))
(define-constant ERR-INVALID-TITLE (err u103))
(define-constant ERR-INVALID-BUDGET (err u104))
(define-constant ERR-INVALID-DURATION (err u105))
(define-constant ERR-INVALID-ADDRESS (err u106))
(define-constant ERR-ALREADY-PARTICIPANT (err u107))
(define-constant ERR-NOT-PARTICIPANT (err u108))
(define-constant ERR-INVALID-STATUS (err u109))
(define-constant ERR-PROJECT-NOT-ACTIVE (err u110))

;; Project status constants
(define-constant STATUS-ACTIVE u1)
(define-constant STATUS-COMPLETED u2)
(define-constant STATUS-CANCELLED u3)

;; Participant role constants
(define-constant ROLE-OWNER u1)
(define-constant ROLE-CONTRACTOR u2)
(define-constant ROLE-VERIFIER u3)

;; Validation constants
(define-constant MIN-TITLE-LENGTH u1)
(define-constant MAX-TITLE-LENGTH u100)
(define-constant MIN-DESCRIPTION-LENGTH u1)
(define-constant MAX-DESCRIPTION-LENGTH u500)
(define-constant MIN-BUDGET u1)
(define-constant MIN-DURATION u1)
(define-constant MAX-DURATION u3650) ;; ~10 years in days

;; data vars
;;

;; Counter for generating unique project IDs
(define-data-var next-project-id uint u1)

;; data maps
;;

;; Project data structure storing comprehensive project information
;; Maps project-id -> project details
(define-map projects
  { project-id: uint }
  {
    title: (string-utf8 100),
    description: (string-utf8 500),
    owner: principal,
    contractor: (optional principal),
    budget: uint,
    duration-days: uint,
    created-at: uint,
    status: uint
  }
)

;; Maps project participants to their roles
;; Composite key: { project-id, participant } -> role
(define-map project-participants
  { project-id: uint, participant: principal }
  { role: uint }
)

;; Verifier list for each project
;; Maps project-id -> list of verifier principals
(define-map project-verifiers
  { project-id: uint }
  { verifiers: (list 10 principal) }
)

;; public functions
;;

;; Register a new construction project
;;
;; Creates a new project with the provided metadata and assigns the
;; transaction sender as the project owner.
;;
;; @param title: Project title (1-100 characters)
;; @param description: Detailed project description (1-500 characters)
;; @param budget: Total project budget in microSTX
;; @param duration-days: Expected project duration in days
;;
;; @returns: (ok project-id) on success, error code on failure
(define-public (register-project
    (title (string-utf8 100))
    (description (string-utf8 500))
    (budget uint)
    (duration-days uint)
  )
  (let
    (
      (project-id (var-get next-project-id))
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
    ) ERR-INVALID-TITLE)
    (asserts! (>= budget MIN-BUDGET) ERR-INVALID-BUDGET)
    (asserts! (and
      (>= duration-days MIN-DURATION)
      (<= duration-days MAX-DURATION)
    ) ERR-INVALID-DURATION)

    ;; Create project record
    (map-set projects
      { project-id: project-id }
      {
        title: title,
        description: description,
        owner: sender,
        contractor: none,
        budget: budget,
        duration-days: duration-days,
        created-at: stacks-block-height,
        status: STATUS-ACTIVE
      }
    )

    ;; Add owner as participant
    (map-set project-participants
      { project-id: project-id, participant: sender }
      { role: ROLE-OWNER }
    )

    ;; Initialize empty verifier list
    (map-set project-verifiers
      { project-id: project-id }
      { verifiers: (list) }
    )

    ;; Increment project ID counter
    (var-set next-project-id (+ project-id u1))

    ;; Return success with project ID
    (ok project-id)
  )
)

;; Assign a contractor to a project
;;
;; Only the project owner can assign a contractor.
;; The contractor must not already be a participant.
;;
;; @param project-id: ID of the project
;; @param contractor: Principal address of the contractor
;;
;; @returns: (ok true) on success, error code on failure
(define-public (assign-contractor
    (project-id uint)
    (contractor principal)
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Validate sender is project owner
    (asserts! (is-eq sender (get owner project)) ERR-NOT-AUTHORIZED)

    ;; Validate project is active
    (asserts! (is-eq (get status project) STATUS-ACTIVE) ERR-PROJECT-NOT-ACTIVE)

    ;; Validate contractor is not already a participant
    (asserts! (is-none (map-get? project-participants { project-id: project-id, participant: contractor }))
      ERR-ALREADY-PARTICIPANT)

    ;; Update project with contractor
    (map-set projects
      { project-id: project-id }
      (merge project { contractor: (some contractor) })
    )

    ;; Add contractor as participant
    (map-set project-participants
      { project-id: project-id, participant: contractor }
      { role: ROLE-CONTRACTOR }
    )

    (ok true)
  )
)

;; Add a verifier to a project
;;
;; Only the project owner can add verifiers.
;; Verifiers are responsible for milestone verification.
;;
;; @param project-id: ID of the project
;; @param verifier: Principal address of the verifier
;;
;; @returns: (ok true) on success, error code on failure
(define-public (add-verifier
    (project-id uint)
    (verifier principal)
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (verifiers-data (unwrap! (map-get? project-verifiers { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (current-verifiers (get verifiers verifiers-data))
      (sender tx-sender)
    )
    ;; Validate sender is project owner
    (asserts! (is-eq sender (get owner project)) ERR-NOT-AUTHORIZED)

    ;; Validate project is active
    (asserts! (is-eq (get status project) STATUS-ACTIVE) ERR-PROJECT-NOT-ACTIVE)

    ;; Validate verifier is not already a participant
    (asserts! (is-none (map-get? project-participants { project-id: project-id, participant: verifier }))
      ERR-ALREADY-PARTICIPANT)

    ;; Add verifier to list
    (map-set project-verifiers
      { project-id: project-id }
      { verifiers: (unwrap! (as-max-len? (append current-verifiers verifier) u10) ERR-NOT-AUTHORIZED) }
    )

    ;; Add verifier as participant
    (map-set project-participants
      { project-id: project-id, participant: verifier }
      { role: ROLE-VERIFIER }
    )

    (ok true)
  )
)

;; Update project status
;;
;; Only the project owner can update the project status.
;; Valid statuses: active (1), completed (2), cancelled (3)
;;
;; @param project-id: ID of the project
;; @param new-status: New status value (1, 2, or 3)
;;
;; @returns: (ok true) on success, error code on failure
(define-public (update-project-status
    (project-id uint)
    (new-status uint)
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (sender tx-sender)
    )
    ;; Validate sender is project owner
    (asserts! (is-eq sender (get owner project)) ERR-NOT-AUTHORIZED)

    ;; Validate status is valid
    (asserts! (or
      (is-eq new-status STATUS-ACTIVE)
      (is-eq new-status STATUS-COMPLETED)
      (is-eq new-status STATUS-CANCELLED)
    ) ERR-INVALID-STATUS)

    ;; Update project status
    (map-set projects
      { project-id: project-id }
      (merge project { status: new-status })
    )

    (ok true)
  )
)

;; read only functions
;;

;; Get project details by ID
;;
;; @param project-id: ID of the project
;;
;; @returns: (some project-data) if found, none if not found
(define-read-only (get-project (project-id uint))
  (map-get? projects { project-id: project-id })
)

;; Get participant role for a specific project
;;
;; @param project-id: ID of the project
;; @param participant: Principal address of the participant
;;
;; @returns: (some role-data) if participant exists, none otherwise
(define-read-only (get-participant-role
    (project-id uint)
    (participant principal)
  )
  (map-get? project-participants { project-id: project-id, participant: participant })
)

;; Get all verifiers for a project
;;
;; @param project-id: ID of the project
;;
;; @returns: (some verifiers-list) if project exists, none otherwise
(define-read-only (get-project-verifiers (project-id uint))
  (map-get? project-verifiers { project-id: project-id })
)

;; Check if an address is the project owner
;;
;; @param project-id: ID of the project
;; @param address: Principal address to check
;;
;; @returns: true if address is owner, false otherwise
(define-read-only (is-project-owner
    (project-id uint)
    (address principal)
  )
  (match (map-get? projects { project-id: project-id })
    project (is-eq address (get owner project))
    false
  )
)

;; Check if project is active
;;
;; @param project-id: ID of the project
;;
;; @returns: true if project is active, false otherwise
(define-read-only (is-project-active (project-id uint))
  (match (map-get? projects { project-id: project-id })
    project (is-eq (get status project) STATUS-ACTIVE)
    false
  )
)

;; Get the current project ID counter value
;;
;; @returns: Next project ID that will be assigned
(define-read-only (get-next-project-id)
  (var-get next-project-id)
)

;; private functions
;;
