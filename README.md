# Blockchain-Verified Construction Project Milestone and Payment System

A decentralized system built on the Stacks blockchain for managing construction project milestones, verification workflows, and secure milestone-based payments. This system ensures transparency, accountability, and automated payment releases upon verified milestone completion.

## Overview

Construction projects often face challenges with payment disputes, milestone verification, and trust between project owners and contractors. This blockchain-based solution addresses these issues by:

- **Transparent Project Tracking**: All project details, milestones, and participants are recorded on-chain
- **Decentralized Verification**: Multi-party verification system ensures milestone completion before payment release
- **Secure Escrow**: Funds are locked in smart contracts and released only upon verified milestone completion
- **Immutable Audit Trail**: Complete history of project progress, verifications, and payments

## System Architecture

The system consists of four independent, modular smart contracts:

### 1. Project Registry Contract (`project-registry.clar`)

**Purpose**: Manages construction project creation, metadata storage, and participant role management.

**Key Responsibilities**:
- Register new construction projects with comprehensive metadata
- Define and manage project participants (owner, contractor, verifiers)
- Store project timeline, budget, and description information
- Track project status throughout its lifecycle
- Provide project lookup and query functions

**Why This Contract**: Centralizes project data management and ensures all participants have clearly defined roles and permissions, forming the foundation for the entire system.

### 2. Milestone Tracker Contract (`milestone-tracker.clar`)

**Purpose**: Handles milestone definitions, deliverable specifications, and milestone status tracking.

**Key Responsibilities**:
- Create and define project milestones with deliverables
- Associate payment amounts with each milestone
- Track milestone status (pending, in-progress, submitted, completed, rejected)
- Record milestone submission timestamps and evidence
- Maintain milestone completion history
- Enable milestone status queries and reporting

**Why This Contract**: Separates milestone management logic from payment and verification, allowing flexible milestone definitions and clear progress tracking independent of financial operations.

### 3. Payment Escrow Contract (`payment-escrow.clar`)

**Purpose**: Manages secure fund locking, milestone payment allocation, and controlled fund disbursement.

**Key Responsibilities**:
- Accept and lock STX tokens for project funding
- Allocate funds to specific milestones
- Track available, allocated, and released funds
- Execute payment releases upon verification approval
- Handle payment withdrawals by contractors
- Provide fund balance queries and audit trails
- Implement emergency fund recovery mechanisms

**Why This Contract**: Isolates financial operations in a dedicated contract with strict security controls, ensuring funds are only released under verified conditions and maintaining clear separation of concerns.

### 4. Verification System Contract (`verification-system.clar`)

**Purpose**: Implements role-based verification workflow with multi-party approval requirements.

**Key Responsibilities**:
- Define verification requirements for each milestone
- Manage verifier roles and permissions
- Collect and record milestone verification submissions
- Implement approval/rejection logic with threshold requirements
- Emit verification events for payment trigger
- Maintain verification audit trail
- Handle dispute resolution workflows

**Why This Contract**: Provides the critical trust layer by implementing transparent verification processes, ensuring payments are only released when legitimate milestone completion is confirmed by authorized parties.

## Contract Independence

All four contracts are designed to be **fully independent** with no inter-contract dependencies during initial development. Each contract:
- Can be deployed and tested independently
- Has its own complete test suite
- Implements its own error handling and validation
- Defines clear interfaces for potential future integration

## Installation

### Prerequisites

- [Clarinet](https://github.com/hirosystems/clarinet) v1.5.0 or higher
- Node.js v16 or higher (for testing)
- Git

### Setup

```bash
# Clone the repository
git clone <repository-url>
cd Blockchain-Verified-Construction-Project-Milestone-and-Payment-System

# Install dependencies
npm install

# Verify Clarinet installation
clarinet --version
```

## Development Workflow

### Creating a New Contract

```bash
clarinet contract new <contract-name>
```

### Running Syntax Checks

```bash
# Check all contracts
clarinet check

# Check specific contract
clarinet check contracts/<contract-name>.clar
```

### Running Tests

```bash
# Run all tests
npm test

# Run tests for specific contract
npm test -- <contract-name>
```

## Testing Strategy

Each contract includes comprehensive test coverage:

- **Unit Tests**: Test individual functions in isolation
- **Integration Tests**: Test contract interactions (for future integration phase)
- **Edge Case Tests**: Test boundary conditions and error handling
- **Security Tests**: Test access controls, validation, and attack vectors

All tests use Clarinet's testing framework and must pass before contract deployment.

## Project Structure

```
.
├── contracts/           # Clarity smart contracts
├── tests/              # Contract test suites
├── settings/           # Deployment configurations
├── docs/               # Additional documentation
├── Clarinet.toml       # Clarinet configuration
├── package.json        # Node.js dependencies
├── tsconfig.json       # TypeScript configuration
└── vitest.config.js    # Test runner configuration
```

## Deployment

Deployment configurations for different networks are stored in `settings/`:

- `Devnet.toml` - Local development network
- `Testnet.toml` - Stacks testnet
- `Mainnet.toml` - Stacks mainnet (production)

```bash
# Deploy to devnet
clarinet integrate

# Deploy to testnet
clarinet deploy --testnet

# Deploy to mainnet
clarinet deploy --mainnet
```

## Usage Example

### 1. Register a Project

```clarity
(contract-call? .project-registry register-project
  "Downtown Office Building"
  "Construction of 10-story office building"
  u1000000 ;; Budget in STX
  u180)    ;; Duration in days
```

### 2. Create Milestones

```clarity
(contract-call? .milestone-tracker create-milestone
  u1 ;; Project ID
  "Foundation Complete"
  "Concrete foundation poured and cured"
  u200000) ;; Payment amount
```

### 3. Fund Project

```clarity
(contract-call? .payment-escrow deposit-funds
  u1 ;; Project ID
  u1000000) ;; Amount in STX
```

### 4. Submit Milestone for Verification

```clarity
(contract-call? .milestone-tracker submit-milestone
  u1 ;; Project ID
  u1 ;; Milestone ID
  "ipfs://QmXxx...") ;; Evidence hash
```

### 5. Verify and Approve

```clarity
(contract-call? .verification-system submit-verification
  u1 ;; Project ID
  u1 ;; Milestone ID
  true) ;; Approved
```

### 6. Release Payment

```clarity
(contract-call? .payment-escrow release-payment
  u1 ;; Project ID
  u1) ;; Milestone ID
```

## Security Considerations

- All contracts implement comprehensive input validation
- Access controls ensure only authorized parties can perform sensitive operations
- Payment releases require verified milestone completion
- Emergency mechanisms allow fund recovery in exceptional circumstances
- All state changes are logged for audit trails
- Contracts follow Clarity best practices for safety and decidability

## Contributing

This project follows professional development standards:

1. Create feature branches from `main`
2. Develop with comprehensive tests
3. Ensure all tests pass (`npm test`)
4. Verify contracts pass syntax checks (`clarinet check`)
5. Submit pull requests with clear descriptions
6. Follow Clarity naming conventions and coding standards

## License

[Specify your license here]

## Support

For issues, questions, or contributions, please [open an issue](link-to-issues) or contact the development team.

## Roadmap

- [x] Project initialization
- [ ] Core contract development
  - [ ] Project Registry
  - [ ] Milestone Tracker
  - [ ] Payment Escrow
  - [ ] Verification System
- [ ] Comprehensive test suites
- [ ] Contract integration
- [ ] Frontend dApp development
- [ ] Testnet deployment
- [ ] Security audit
- [ ] Mainnet deployment
