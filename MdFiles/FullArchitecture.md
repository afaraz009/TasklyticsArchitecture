## Full Architecture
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
