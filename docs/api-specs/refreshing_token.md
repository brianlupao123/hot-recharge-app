---
agentTools:
  projectIndex: https://hot-api-v3.readme.io/llms.txt
---

# Refreshing Token

Refreshing Hot JWT Token

# Overview

Due to the short lifetime of Hot Recharge API tokens it is important to implement refreshing of tokens so that you do not need to re-authenticate.

# Refresh Request

| Field        | Type   | Description                                       |
| :----------- | :----- | :------------------------------------------------ |
| token        | string | JWT Token provided in authentication response     |
| refreshToken | string | Refresh Token provided in authentication response |

# Refresh Response

| Field        | Type   | Description                              |
| :----------- | :----- | :--------------------------------------- |
| token        | string | New JWT Token for use                    |
| refreshToken | string | Refresh Token for us in refreshing token |

```json Successful Refresh Response
{
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0ZXN0QGhvdC5jby56dyIsImp0aSI6IjFkNjI2YjkwLTJjZjctNGQyMC04NzllLTczODg1ZGQ0ZDliYSIsImVtYWlsIjoidGVzdEBob3QuY28uenciLCJpZCI6IjEyMzQ1NiIsIkFjY291bnRJZCI6IjEyMzQ1NiIsIm5iZiI6MTY5NDUwNDc0NywiZXhwIjoxNjk0NTA1MDQ3LCJpYXQiOjE2OTQ1MDQ3NDd9.7x0bZu8Q_Kxlvou_4TzXaiProbAnv2sYL1uwKxfGoWE",
    "refreshToken": "GbJKHE7zww6Ng9vsbzmuo6G19k6aL+UxVox+ITeQz7E="
}
```
```json Failed Refresh Response
{
  "errors": [
    "User/password combination is wrong."
  ]
}
```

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
    "/identity/refresh": {
      "post": {
        "summary": "Refreshing Token",
        "description": "Refreshing Hot JWT Token",
        "operationId": "refreshing-token",
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "token": {
                    "type": "string",
                    "description": "The JWT Token that has Expired"
                  },
                  "refreshToken": {
                    "type": "string",
                    "description": "Refresh Token provided during login"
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
                    "value": "{\n    \"token\": \"[New JWT Token]\",\n    \"refreshToken\": \"[New Refresh Token]\"\n}"
                  }
                },
                "schema": {
                  "type": "object",
                  "properties": {
                    "token": {
                      "type": "string",
                      "example": "[New JWT Token]"
                    },
                    "refreshToken": {
                      "type": "string",
                      "example": "[New Refresh Token]"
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
                    "value": "{\n    \"errors\": [\n        \"This token hasn't expired yet\"\n    ]\n}"
                  }
                },
                "schema": {
                  "type": "object",
                  "properties": {
                    "errors": {
                      "type": "array",
                      "items": {
                        "type": "string",
                        "example": "This token hasn't expired yet"
                      }
                    }
                  }
                }
              }
            }
          }
        },
        "deprecated": false,
        "security": []
      }
    }
  },
  "x-readme": {
    "headers": [],
    "explorer-enabled": true,
    "proxy-enabled": true
  },
  "x-readme-fauxas": true,
  "_id": "64ff0a6b709108106bf830b1:64ff230619ba4a173f766247"
}
```
