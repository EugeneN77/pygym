"""Block-level metadata, from the 90-day plan in the video."""
VIDEO_ID = "XK7IjeTLam8"

BLOCKS = [
    {
        "id": 1,
        "title": "Core Language",
        "days": [
            1,
            30
        ],
        "videoStart": 90,
        "videoEnd": 180,
        "focus": "Master the fundamentals without getting distracted by complex environments. Start by coding directly in your browser.",
        "topics": [
            "Basics: variables, data types, strings and f-strings",
            "Data structures: lists and dictionaries, the primary data formats for AI models",
            "Logic & flow: if statements, loops and functions",
            "Usability: modules and packages to leverage existing code",
            "Utilities: list comprehensions, file handling, slicing, numeric operations, try/except"
        ],
        "skip": "GUI/game development, building classes from scratch, decorators and generators.",
        "outcome": "A program that reads data from a file, processes it, and handles bad inputs gracefully without crashing."
    },
    {
        "id": 2,
        "title": "Python for AI",
        "days": [
            31,
            60
        ],
        "videoStart": 282,
        "videoEnd": 388,
        "focus": "Shift from general programming to AI-specific workflows.",
        "topics": [
            "Model integration: SDKs from providers like Anthropic to call model APIs",
            "Data management: JSON, parsing structured output, Pydantic validation",
            "Networking: HTTP/APIs and managing environment variables and secrets securely",
            "Reliability: retries for rate limits and API timeouts",
            "AI basics: embeddings to turn text into numbers for semantic search"
        ],
        "skip": "Training models from scratch and heavy math – you're building with models, not inventing them.",
        "outcome": "A working chatbot that returns validated, structured data and a functional search tool.",
        "project": "Build a RAG (Retrieval-Augmented Generation) assistant that performs semantic search over your own documents."
    },
    {
        "id": 3,
        "title": "Engineering Like a Pro",
        "days": [
            61,
            90
        ],
        "videoStart": 388,
        "videoEnd": 498,
        "focus": "Transition from writing scripts to building production-ready applications.",
        "topics": [
            "Local setup: toolchains like uv for package and environment management",
            "Tooling: real IDEs (VS Code, PyCharm, Cursor) and Git/GitHub",
            "Intermediate Python: classes for reusable client wrappers, type hints",
            "Performance: asyncio for concurrent API requests",
            "Quality assurance: testing with pytest",
            "Deployment: turning the project into a web service with FastAPI"
        ],
        "skip": "Premature micro-optimisation and complex infrastructure (Kubernetes) – a single container is enough.",
        "outcome": "A professional-grade, deployed AI application with a clean repository and an easy-to-run setup command.",
        "project": "Build a fully deployed RAG assistant accessible via a public link, using async requests and thorough testing."
    }
]
