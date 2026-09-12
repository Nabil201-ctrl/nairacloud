.PHONY: help dev infra migrate seed test build agent openapi

help:
	@echo "make infra     - postgres + redis"
	@echo "make migrate   - prisma migrate deploy + generate"
	@echo "make seed      - seed plans, nodes, admin"
	@echo "make dev       - api watch (needs infra)"
	@echo "make worker    - worker watch"
	@echo "make ws        - ws-gateway watch"
	@echo "make test      - jest"
	@echo "make agent     - build Go node-agent"
	@echo "make openapi   - dump OpenAPI JSON"

infra:
	docker compose up -d postgres redis

migrate:
	npx prisma migrate dev --schema packages/prisma/schema.prisma --name init

seed:
	npm run prisma:seed

dev:
	npm run start:api:dev

worker:
	npm run start:worker:dev

ws:
	npm run start:ws:dev

test:
	npm test

agent:
	cd apps/node-agent && go build -o bin/node-agent .

openapi:
	npm run openapi:dump
