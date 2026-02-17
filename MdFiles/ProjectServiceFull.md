```mermaid
graph TB
    subgraph "API Gateway"
        GW[API Gateway<br/>JWT → Service Token]
    end

    subgraph "5-project-service (Port 4004)"
        subgraph "Middleware Pipeline"
            RL[Rate Limiter]
            SI[Sanitize Input]
            SA[Service Auth<br/>Token Validation]
            VAL[Joi Validation]
            PERM[Authorization<br/>Service]
        end

        subgraph "Routes"
            WR[Workspace Routes<br/>/api/v1/workspaces]
            PR[Project Routes<br/>/api/v1/.../projects]
            TR[Task Routes<br/>/api/v1/.../tasks]
            STR[SubTask Routes<br/>/api/v1/.../subtasks]
            CR[Comment Routes<br/>/api/v1/.../comments]
            BR[Bug Routes<br/>/api/v1/.../bugs]
            SPR[Sprint Routes<br/>/api/v1/.../sprints]
            PIR[Program Increment Routes<br/>/api/v1/.../program-increments]
            WIR[Workspace Invitation Routes]
            PIR2[Project Invitation Routes]
            AR[Analytics Routes]
            SR[Search Routes]
            RR[Risk Analysis Routes]
            MR[Methodology Routes]
            FUR[File Upload Routes]
            CHR[Chat Routes]
        end

        subgraph "Controllers"
            WC[Workspace Controller]
            TC[Task Controller<br/>Projects + Tasks]
            STC[Stage Controller]
            CC[Comment Controller]
            BC[Bug Controller]
            SC[Sprint Controller]
            PIC[Program Increment Controller]
            WIC[Workspace Invitation Controller]
            PIC2[Project Invitation Controller]
            PMC[Project Member Controller]
            AC[Analytics Controller]
            TTC[Time Tracking Controller]
            FC[File Upload Controller]
            CHC[Chat Controller]
            SEC[Search Controller]
            RAC[Risk Analysis Controller]
            MC[Methodology Controller]
        end

        subgraph "Services"
            AS[Authorization Service]
            ACTS[Activity Service]
            DEP[Dual Event Publisher]
            ULS[User Lookup Service<br/>RabbitMQ RPC + Cache]
            CDS[Cascade Deletion Service]
            IES[Invitation Expiration Service]
            ISM[Invitation State Machine]
            AIS[Atomic Invitation Service]
            AAS[Analytics Aggregation Service]
            ACS[Analytics Cache Service]
            BS[Bug Service]
            RAS[Risk Analysis Service]
            SS[Search Service]
            FUS[File Upload Service]
            CBS[Circuit Breaker Service]
            IDS[Idempotency Service]
        end

        subgraph "Models"
            MW[Workspace]
            MP[Project]
            MT[Task]
            MST[SubTask]
            MCM[Comment]
            MI[Invitation]
            MB[Bug]
            MSP[Sprint]
            MPI[Program Increment]
            MA[Activity]
            MTL[TimeLog]
            MGC[GroupChat]
        end

        subgraph "Queues (RabbitMQ)"
            PInvC[Project Invitation Consumer]
            ICmdC[Invitation Command Consumer]
            IAC[Invitation Accept Consumer]
            FCC[Flow Command Consumer]
            NP[Notification Provider]
        end

        subgraph "Cache (Redis)"
            PC[Project Cache<br/>Multi-level + Distributed Locks]
        end

        subgraph "Metrics"
            PROM[Prometheus<br/>project/task/invitation counters]
        end
    end

    subgraph "External Services"
        MONGO[(MongoDB)]
        REDIS[(Redis)]
        RABBIT[(RabbitMQ)]
        ES[(Elasticsearch)]
        CLOUD[(Cloudinary)]
        US[User Service]
        NS[Notification Service]
    end

    %% Client flow
    GW -->|x-service-token| RL
    RL --> SI --> SA --> VAL --> PERM

    %% Routes to Controllers
    PERM --> WR & PR & TR & STR & CR & BR & SPR & PIR & WIR & PIR2 & AR & SR & RR & MR & FUR & CHR
    WR --> WC
    PR --> TC & STC & PMC & PIC2
    TR --> TC & TTC
    STR --> TC
    CR --> CC
    BR --> BC
    SPR --> SC
    PIR --> PIC
    WIR --> WIC
    AR --> AC
    SR --> SEC
    RR --> RAC
    MR --> MC
    FUR --> FC
    CHR --> CHC

    %% Controllers to Services
    TC --> AS & ACTS & DEP & ULS & PC & PROM
    WC --> AS & ACTS & DEP & CDS & PC
    WIC --> AIS & ISM & IES & DEP
    PIC2 --> AIS & ISM & DEP
    CC --> AS & ACTS
    BC --> BS & AS
    SC --> AS
    PIC --> AS
    AC --> AAS & ACS
    SEC --> SS
    RAC --> RAS
    FC --> FUS

    %% Services to Models
    TC --> MP & MT & MST & MTL & MGC
    WC --> MW & MP
    WIC --> MI & MW
    PIC2 --> MI & MP
    CC --> MCM
    BC --> MB
    SC --> MSP
    PIC --> MPI
    ACTS --> MA

    %% External connections
    MP & MT & MW & MI --> MONGO
    PC --> REDIS
    DEP --> RABBIT
    ULS -->|RPC: user.details.request| RABBIT
    RABBIT -->|user.details.response| ULS
    NP --> RABBIT
    PInvC & ICmdC & IAC & FCC --> RABBIT
    SS --> ES
    FUS --> CLOUD
    RABBIT -->|Events| NS
    RABBIT -->|RPC| US
```
