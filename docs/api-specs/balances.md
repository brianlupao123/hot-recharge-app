---
agentTools:
  projectIndex: https://hot-api-v3.readme.io/llms.txt
---

# Balances

# Available Account Types

There are 4 Stock Accounts that work like wallets. A balance is required to be able to recharge. For example, the ZWG balance cannot be used to perform a Zesa Token recharge. This is because of ZIMRA requirements. The office can do a Trade-In between accounts if you need balance in the other account of the same Currency.

| Account Type Id | Account Name             |
| :-------------- | :----------------------- |
| 1               | ZWG                      |
| 2               | ZWG Non-VAT (Utilitiies) |
| 3               | USD                      |
| 4               | USD Non-VAT (Utilitiies) |

# Balance Model

| Field         | Type    | Description                                     |
| :------------ | :------ | :---------------------------------------------- |
| AccountTypeId | Int     | The Account Type Id for the type of the account |
| Name          | string  | Name of the type of account e.g., ZWG Non-VAT   |
| Balance       | decimal | Balance for the type of account queried         |

> 🚧 Parameter: AccountTypeId
>
> The Account type parameter below is listed as required but is it optional on the API. When the API returns a list of all account balances when AccountTypeId is not provided in the path.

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
    "/account/balance/{AccountTypeId}": {
      "get": {
        "summary": "Balances",
        "description": "",
        "operationId": "balances",
        "parameters": [
          {
            "name": "AccountTypeId",
            "in": "path",
            "description": "The Id of the account type being queried. This is optional and when it is not provided the API return a list of all the available account balances",
            "schema": {
              "type": "string",
              "default": "0"
            },
            "required": true
          }
        ],
        "responses": {
          "200": {
            "description": "200",
            "content": {
              "application/json": {
                "examples": {
                  "Result": {
                    "value": "[\n    {\n        \"accountTypeId\": 1,\n        \"name\": \"ZiG\",\n        \"balance\": 9006.19\n    },\n    {\n        \"accountTypeId\": 3,\n        \"name\": \"USD\",\n        \"balance\": 1.9095\n    },\n    {\n        \"accountTypeId\": 2,\n        \"name\": \"Utility ZiG\",\n        \"balance\": 200000\n    },\n    {\n        \"accountTypeId\": 4,\n        \"name\": \"Utility USD\",\n        \"balance\": 0\n    }\n]"
                  }
                },
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "accountTypeId": {
                        "type": "integer",
                        "example": 1,
                        "default": 0
                      },
                      "name": {
                        "type": "string",
                        "example": "ZiG"
                      },
                      "balance": {
                        "type": "number",
                        "example": 9006.19,
                        "default": 0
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
  "_id": "64ff0a6b709108106bf830b1:64ff274e68b6650057b8cb78"
}
```
