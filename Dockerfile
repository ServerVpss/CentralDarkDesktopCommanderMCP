
{
  "services": {
    "mcp": {
      "image": "${MCP_COMMERCIAL_IMAGE:?Imagem HTTP homologada do fork}",
      "pull_policy": "never",
      "ports": [
        "127.0.0.1:9100:9100"
      ],
      "environment": {
        "MCP_HOST": "0.0.0.0",
        "MCP_PUBLIC_URL": "https://mcp.centralldark.com",
        "CENTRALDARK_DEVICE_REGISTRY_PATH": "/data/mcp/mcp-device-registry.json",
        "CENTRALDARK_LOG_ROOT": "/app/logs",
        "MCP_LOG_DIR": "/app/logs/mcp",
        "HUB_MISSION_CONSUMER_ENABLED": "false"
      },
      "env_file": [
        "${MCP_COMMERCIAL_ENV_FILE:?Ambiente exclusivo do produto}"
      ],
      "read_only": true,
      "restart": "unless-stopped",
      "cap_drop": [
        "ALL"
      ],
      "security_opt": [
        "no-new-privileges:true"
      ],
      "tmpfs": [
        "/tmp",
        "/app/logs"
      ],
      "volumes": [
        "mcp_commercial_state:/data/mcp"
      ],
      "healthcheck": {
        "test": [
          "CMD",
          "node",
          "-e",
          "fetch('http://127.0.0.1:9100/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
        ],
        "interval": "30s",
        "timeout": "5s",
        "retries": 3,
        "start_period": "15s"
      }
    }
  },
  "volumes": {
    "mcp_commercial_state": {}
  }
}
