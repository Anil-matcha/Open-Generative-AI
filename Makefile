# Makefile for Open Generative AI
# Thin wrapper around the npm scripts in package.json and docker compose.
# Run `make` or `make help` to list available targets.

NPM     ?= npm
COMPOSE ?= docker compose
# Network for RUN steps during the Docker build: default, host or none.
# Use `make docker-up DOCKER_NETWORK=host` if the build can't reach npm.
DOCKER_NETWORK ?= default

.DEFAULT_GOAL := help

.PHONY: help setup submodules install packages \
        dev build start test lint \
        vite-dev vite-build \
        electron-dev electron-build electron-build-win electron-build-linux electron-build-all \
        deb docker-up docker-down docker-logs clean

help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "Usage: make <target>\n\nTargets:\n"} \
		/^[a-zA-Z0-9_-]+:.*##/ { printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------

setup: ## Full first-time setup (submodules + install + build packages)
	$(NPM) run setup

submodules: ## Initialise/update git submodules
	git submodule update --init --recursive

install: ## Install npm dependencies
	$(NPM) install

packages: ## Build workspace packages (workflow, agent, design, studio)
	$(NPM) run build:packages

node_modules: package.json
	$(NPM) install
	@touch node_modules

# ---------------------------------------------------------------------------
# Web app (Next.js)
# ---------------------------------------------------------------------------

dev: node_modules ## Run Next.js dev server (http://localhost:3000)
	$(NPM) run dev

build: node_modules ## Production build of the Next.js app
	$(NPM) run build

start: ## Start the production Next.js server (run `make build` first)
	$(NPM) run start

test: node_modules ## Run tests
	$(NPM) test

lint: node_modules ## Run linter
	$(NPM) run lint

# ---------------------------------------------------------------------------
# Vite
# ---------------------------------------------------------------------------

vite-dev: node_modules ## Run Vite dev server
	$(NPM) run vite:dev

vite-build: node_modules ## Build with Vite
	$(NPM) run vite:build

# ---------------------------------------------------------------------------
# Desktop app (Electron)
# ---------------------------------------------------------------------------

electron-dev: node_modules ## Run the Electron desktop app
	$(NPM) run electron:dev

electron-build: node_modules ## Build Electron app for macOS
	$(NPM) run electron:build

electron-build-win: node_modules ## Build Electron app for Windows
	$(NPM) run electron:build:win

electron-build-linux: node_modules ## Build Electron app for Linux (AppImage + .deb)
	$(NPM) run electron:build:linux

electron-build-all: node_modules ## Build Electron app for all platforms
	$(NPM) run electron:build:all

deb: node_modules ## Package Linux .deb
	$(NPM) run package:linux:deb

# ---------------------------------------------------------------------------
# Docker
# ---------------------------------------------------------------------------

docker-up: ## Build and run with Docker (http://localhost:3001); DOCKER_NETWORK=host if the build can't reach npm
	DOCKER_NETWORK=$(DOCKER_NETWORK) $(COMPOSE) up --build -d

docker-down: ## Stop Docker containers
	$(COMPOSE) down

docker-logs: ## Follow Docker container logs
	$(COMPOSE) logs -f

# ---------------------------------------------------------------------------
# Cleanup
# ---------------------------------------------------------------------------

clean: ## Remove build outputs (.next, dist, release)
	rm -rf .next dist release
