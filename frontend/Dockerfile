# Stage 1: Build the Go application
FROM golang:1.22-alpine AS builder

WORKDIR /app

# Copy module definition and build files
COPY go.mod ./
COPY main.go ./

# Compile Go natively for extreme performance and tiny memory footprint
RUN CGO_ENABLED=0 GOOS=linux go build -o server main.go

# Stage 2: Minimal run container
FROM alpine:latest

WORKDIR /app

# Install certificates for secure outbound traffic (if needed)
RUN apk --no-cache add ca-certificates

# Copy compiled machine binary from Stage 1
COPY --from=builder /app/server .

# Copy static assets and HTML templates (required for presentation layer)
COPY static/ ./static/
COPY templates/ ./templates/

# Expose Go Frontend Port
EXPOSE 8080

# Run compiled native binary
CMD ["./server"]
