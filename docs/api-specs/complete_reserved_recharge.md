---
agentTools:
  projectIndex: https://hot-api-v3.readme.io/llms.txt
---

# Complete Reserved Recharge

This is how to complete a reserved recharge.

## Responses

The responses for this method with the same a normal recharge responses. You can find responses on the main recharge page [here](https://hot-api-v3.readme.io/reference/recharge-product)

# OpenAPI definition

```json
{
  "openapi": "3.1.0",
  "info": {
    "title": "Hot API v3",
    "version": "3.0"
  },
  "servers": [
    {
      "url": "https://ssl.hot.co.zw/api/v3/"
    }
  ],
  "components": {
    "securitySchemes": {
      "sec0": {
        "type": "oauth2",
        "flows": {
          "clientCredentials": {
            "tokenUrl": "https://example.com/oauth2/token",
            "scopes": {}
          }
        }
      }
    }
  },
  "security": [
    {
      "sec0": []
    }
  ],
  "paths": {
    "/products/recharge/complete": {
      "post": {
        "summary": "Complete Reserved Recharge",
        "description": "This is how to complete a reserved recharge.",
        "operationId": "complete-reserved-recharge",
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "AgentReference",
                  "OriginalReference",
                  "Confirmed"
                ],
                "properties": {
                  "AgentReference": {
                    "type": "string",
                    "default": "{{GUID}}"
                  },
                  "OriginalReference": {
                    "type": "string",
                    "description": "The reference of the transaction that was reserved"
                  },
                  "Confirmed": {
                    "type": "boolean",
                    "description": "Confirmation that the reservation should be completed. If the value is \"false\" the reservation will be cancelled"
                  },
                  "ConfirmationData": {
                    "type": "string",
                    "description": "Data to be attached to transaction confirmation. I.e POS or Payment Reference received from the transaction"
                  }
                }
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "200",
            "content": {
              "application/json": {
                "examples": {
                  "Result": {
                    "value": "{\n    \"successful\": true,\n    \"rechargeId\": 185434854,\n    \"amount\": 1,\n    \"discount\": 0,\n    \"balance\": {\n        \"accountTypeId\": 1,\n        \"name\": \"ZWG\",\n        \"balance\": 9.00\n    },\n    \"message\": \"Credit Successful\",\n    \"rechargeData\": {\n        \"Network\": \"Econet\",\n        \"Target\": \"0772929223\",\n        \"Cost\": \"1.00000000\"\n    }\n}"
                  }
                },
                "schema": {
                  "type": "object",
                  "properties": {
                    "successful": {
                      "type": "boolean",
                      "example": true,
                      "default": true
                    },
                    "rechargeId": {
                      "type": "integer",
                      "example": 185434854,
                      "default": 0
                    },
                    "amount": {
                      "type": "integer",
                      "example": 1,
                      "default": 0
                    },
                    "discount": {
                      "type": "integer",
                      "example": 0,
                      "default": 0
                    },
                    "balance": {
                      "type": "object",
                      "properties": {
                        "accountTypeId": {
                          "type": "integer",
                          "example": 1,
                          "default": 0
                        },
                        "name": {
                          "type": "string",
                          "example": "ZWG"
                        },
                        "balance": {
                          "type": "integer",
                          "example": 9,
                          "default": 0
                        }
                      }
                    },
                    "message": {
                      "type": "string",
                      "example": "Credit Successful"
                    },
                    "rechargeData": {
                      "type": "object",
                      "properties": {
                        "Network": {
                          "type": "string",
                          "example": "Econet"
                        },
                        "Target": {
                          "type": "string",
                          "example": "0772929223"
                        },
                        "Cost": {
                          "type": "string",
                          "example": "1.00000000"
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          "400": {
            "description": "400",
            "content": {
              "application/json": {
                "examples": {
                  "Result": {
                    "value": "{}"
                  }
                },
                "schema": {
                  "type": "object",
                  "properties": {}
                }
              }
            }
          }
        },
        "deprecated": false
      }
    }
  },
  "x-readme": {
    "headers": [],
    "explorer-enabled": true,
    "proxy-enabled": true
  },
  "x-readme-fauxas": true,
  "_id": "64ff0a6b709108106bf830b1:672dbe8d4d7ecb00121b9d7d"
}
```
