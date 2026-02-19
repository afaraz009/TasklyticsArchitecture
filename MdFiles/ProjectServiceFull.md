## Full Plan
```mermaid
graph TB
    Client["Client (Next.js)<br/>https://tasklytics.ai"]
    Client -->|"HTTPS / WebSocket"| GW["Gateway Service :4000"]

    subgraph Services["Application Services"]
        auth-service["auth-service :4002<br/>Node/Express/TS"]
        user-service["user-service :4003<br/>Node/Express/TS"]
        project-service["project-service :4004<br/>Node/Express/TS"]
        notification-service["notification-service :4001<br/>Node/Express/TS"]
        riskagent-service["riskagent-service :4005<br/>Python/FastAPI"]
       
    end

    GW --> auth-service
    GW --> user-service
    GW --> project-service
    GW --> notification-service
    GW --> riskagent-service


    RabbitMQ["RabbitMQ 3.12<br/>Event Mesh"]

    auth-service & user-service & project-service -->|"publish events"| RabbitMQ
    RabbitMQ -->|"consume"| notification-service

    subgraph Persistence["Data Stores"]
        MongoDB["MongoDB"]
    end

    auth-service --> MongoDB
    user-service --> MongoDB
    project-service --> MongoDB
    notification-service --> MongoDB

    subgraph External["External Services"]
        OpenAI["OpenAI API"]
        Cloudinary["Cloudinary CDN"]
        Gmail["Gmail SMTP"]
        Weaviate["Weaviate Vector DB"]
    end

    riskagent-service --> OpenAI & Weaviate
    notification-service --> Gmail
    user-service & project-service --> Cloudinary
```

## Project Service Full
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

## 2. Sequence Diagram: User Creates a Project

```mermaid
sequenceDiagram
    actor User
    participant GW as API Gateway
    participant RL as Rate Limiter
    participant SI as Sanitize Input
    participant SA as Service Auth
    participant VAL as Joi Validator
    participant PERM as Authorization Service
    participant TC as Task Controller
    participant DB as MongoDB
    participant GC as GroupChat Model
    participant PROM as Prometheus
    participant ACTS as Activity Service
    participant PC as Project Cache (Redis)
    participant DEP as Dual Event Publisher
    participant RMQ as RabbitMQ

    User->>GW: POST /api/v1/workspaces/:workspaceId/projects<br/>{name, description, start, end, priority, visibility, methodology}
    GW->>GW: Validate user JWT
    GW->>SA: Forward with x-service-token header

    SA->>RL: Pass through rate limiter
    RL->>SI: sanitizeInput()
    SI->>SI: Strip $ operators (NoSQL injection)<br/>Strip script tags (XSS)
    SI->>SA: validateServiceToken()
    SA->>SA: Decode x-service-token<br/>Populate req.userContext & req.currentUser
    SA->>VAL: validate({ params: workspaceParamsSchema, body: createProjectSchema })
    VAL->>VAL: Validate name (1-200 chars), description,<br/>start, end (>start), priority, visibility,<br/>methodology, methodologyConfig
    VAL->>PERM: checkWorkspacePermission('write')
    PERM->>DB: Find Workspace by ID
    DB-->>PERM: Workspace doc
    PERM->>PERM: Check user is owner or<br/>accepted member with write role

    PERM->>TC: createProject()
    TC->>TC: Validate workspaceId (ObjectId)
    TC->>PERM: checkWorkspaceAccess(workspaceId, currentUser, 'write')
    PERM-->>TC: Access granted

    opt parentProject provided
        TC->>DB: Project.findById(parentProject)
        DB-->>TC: Parent project
        TC->>TC: Verify same workspace<br/>Set type = 'sub-project'
    end

    TC->>DB: Project.create({name, description, start, end,<br/>priority, visibility, type, createdBy,<br/>workspace, members: [{creator as Admin}],<br/>methodology, methodologyConfig, enabledViews})

    Note over DB: Pre-save hook runs:<br/>1. Set default methodology if missing<br/>2. Set enabledViews from methodology defaults<br/>3. Set default stages based on methodology<br/>(e.g. Kanban → Pending/In Progress/Completed)

    DB-->>TC: Created project document

    TC->>GC: GroupChat.create({projectId, workspace})
    GC-->>TC: Group chat created

    opt Sub-project
        TC->>DB: Parent.findByIdAndUpdate($push children)
    end

    par Parallel post-creation steps
        TC->>PROM: trackProjectCreated()
        TC->>ACTS: logActivity({type: 'project_created'})
        ACTS->>DB: Activity.create(...)
        TC->>DB: Workspace.findByIdAndUpdate($push projects)
        TC->>PC: invalidateProjectCache()
        PC->>PC: SCAN-based pattern invalidation<br/>with distributed lock
    end

    TC->>DB: Workspace.findById(workspaceId)
    DB-->>TC: Workspace details (for event payload)

    TC->>DEP: publishProjectCreatedEvent({project, workspace, user})
    DEP->>RMQ: Publish to 'tasklytics-project-events' exchange
    DEP->>RMQ: Publish to 'tasklytics-notifications' exchange

    TC-->>User: 201 {status: true, message: 'Project created successfully', project: {...}}
```


