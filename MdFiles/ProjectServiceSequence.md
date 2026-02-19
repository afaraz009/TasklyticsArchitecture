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
