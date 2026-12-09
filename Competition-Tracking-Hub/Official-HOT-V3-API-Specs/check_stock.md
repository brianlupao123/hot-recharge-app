---
agentTools:
  projectIndex: https://hot-api-v3.readme.io/llms.txt
---

# Check Available Stock

Method for checking available stock and available Bundles using ProductId

# Overview

### Description

This is the end point for checking available Bundles, Data packages and EVD stock.

Bundles are associated with a ProductId. Values, descritptions and meta-Tags are kept up to date and will only be updated once daily at midnight CAT. Only one query per day is required for the system you build.

```json Sample Response
{
    "stock": [
        {
            "productId": 16,
            "name": "Daily Data Bundle  (20MB)",
            "productCode": "DDB20",
            "description": "Daily Data Bundle  (20MB)",
            "value": 28400,
            "currency": "ZiG",
            "walletTypeId": 1
        },
        {
            "productId": 16,
            "name": "Data Daily - 40MB",
            "productCode": "DDB50",
            "description": "Daily Data Bundle (40)",
            "value": 56800, 
          	"currency": "ZiG",
            "walletTypeId": 1
        },
        {
            "productId": 16,
            "name": "Daily Data - 80MB",
            "productCode": "DDB80",
            "description": "Daily Data Bundle  (80MB)",
            "value": 113000,
           	"currency": "ZiG",
            "walletTypeId": 1
        } 
    ]
}
```
```json Invalid Product Response
{
    "type": "https://tools.ietf.org/html/rfc7231#section-6.5.1",
    "title": "One or more validation errors occurred.",
    "status": 400,
    "errors": {
        "ProductId": [
            "Unsupported Brand Exception - \"ProductId\" ProductId is not supported for Stock Query. 67"
        ]
    }
}
```

# Response Model

| Field        | Parameter Type | Description                                                                                                         |
| :----------- | :------------- | :------------------------------------------------------------------------------------------------------------------ |
| ProductId    | int            | The ProductId of product                                                                                            |
| Name         | string         | The name of the stock item. This can be the data bundle name eg. Daily Data Bundle                                  |
| Description  | string         | The description of the bundle or voucher                                                                            |
| ProductCode  | string         | ProductCode is used to identify the specific bundle or voucher to be recharged for the product.                     |
| Value        | decimal        | The value of the bundle being recharged. If the bundle value doesn't match the product code the recharge will fail. |
| Currency     | string         | The Currency of the product                                                                                         |
| WalletTypeId | int            | The Wallet Type Id for the account that will be debited for this transaction                                        |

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
    "/query/stock/{ProductId}": {
      "get": {
        "summary": "Check Available Stock",
        "description": "Method for checking available stock and available Bundles using ProductId",
        "operationId": "check-stock",
        "parameters": [
          {
            "name": "ProductId",
            "in": "path",
            "description": "Id of product to be added when checking stock on a specific product",
            "schema": {
              "type": "string",
              "default": "16"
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
                    "value": "{\n    \"stock\": [\n        {\n          \"productId\": 3,\n          \"name\": \"Bundle of Joy Voice\",\n          \"productCode\": \"BJOU5\",\n          \"description\": \"Bundle of Joy Voice Only Bundle off Net 0min On Net 20min o/Peak 10min\",\n          \"amount\": 0.6,\n          \"currency\": \"USD\",\n          \"walletTypeId\": 3\n        },\n        {\n          \"productId\": 3,\n          \"name\": \"Bundle of Joy Voice\",\n          \"productCode\": \"BOJU1\",\n          \"description\": \"Bundle of Joy Voice(60mins) Net 10min On Net 35min 0/Peak 15min\",\n          \"amount\": 1.2,\n          \"currency\": \"USD\",\n          \"walletTypeId\": 3\n        }\n    ]\n}"
                  }
                },
                "schema": {
                  "type": "object",
                  "properties": {
                    "stock": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "productId": {
                            "type": "integer",
                            "example": 3,
                            "default": 0
                          },
                          "name": {
                            "type": "string",
                            "example": "Bundle of Joy Voice"
                          },
                          "productCode": {
                            "type": "string",
                            "example": "BJOU5"
                          },
                          "description": {
                            "type": "string",
                            "example": "Bundle of Joy Voice Only Bundle off Net 0min On Net 20min o/Peak 10min"
                          },
                          "amount": {
                            "type": "number",
                            "example": 0.6,
                            "default": 0
                          },
                          "currency": {
                            "type": "string",
                            "example": "USD"
                          },
                          "walletTypeId": {
                            "type": "integer",
                            "example": 3,
                            "default": 0
                          }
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
                    "value": "{\n    \"type\": \"https://tools.ietf.org/html/rfc7231#section-6.5.1\",\n    \"title\": \"One or more validation errors occurred.\",\n    \"status\": 400,\n    \"errors\": {\n        \"ProductId\": [\n            \"Unsupported Brand Exception - \\\"ProductId\\\" ProductId is not supported for Stock Query. 67\"\n        ]\n    }\n}\n"
                  }
                },
                "schema": {
                  "type": "object",
                  "properties": {
                    "type": {
                      "type": "string",
                      "example": "https://tools.ietf.org/html/rfc7231#section-6.5.1"
                    },
                    "title": {
                      "type": "string",
                      "example": "One or more validation errors occurred."
                    },
                    "status": {
                      "type": "integer",
                      "example": 400,
                      "default": 0
                    },
                    "errors": {
                      "type": "object",
                      "properties": {
                        "ProductId": {
                          "type": "array",
                          "items": {
                            "type": "string",
                            "example": "Unsupported Brand Exception - \"ProductId\" ProductId is not supported for Stock Query. 67"
                          }
                        }
                      }
                    }
                  }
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
  "_id": "64ff0a6b709108106bf830b1:65002febe7e347003d1f29ba"
}
```
