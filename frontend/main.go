package main

import (
	"bufio"
	"html/template"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// EnvConfig holds configuration variables for the templates
type EnvConfig struct {
	FastApiUrl string
	DjangoUrl  string
	WsUrl      string
}

// loadEnv parses the .env file in the workspace directory with robust local fallbacks
func loadEnv() EnvConfig {
	config := EnvConfig{
		FastApiUrl: "http://localhost:8000",
		DjangoUrl:  "http://localhost:8001",
		WsUrl:      "ws://localhost:8000/ws/tasks",
	}

	// The Go server runs from the frontend directory, so parent directory is ".."
	file, err := os.Open(filepath.Join("..", ".env"))
	if err != nil {
		// Fallback to local file if run from workspace root
		file, err = os.Open(".env")
	}

	if err == nil {
		defer file.Close()
		scanner := bufio.NewScanner(file)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			parts := strings.SplitN(line, "=", 2)
			if len(parts) == 2 {
				key := strings.TrimSpace(parts[0])
				val := strings.TrimSpace(parts[1])
				switch key {
				case "FASTAPI_URL":
					config.FastApiUrl = val
				case "DJANGO_URL":
					config.DjangoUrl = val
				case "WS_URL":
					config.WsUrl = val
				}
			}
		}
	} else {
		log.Printf("Note: .env file not loaded, using default server settings. Error: %v", err)
	}

	return config
}

func main() {
	// Serve static files (CSS, JS, images) from the "static" folder
	fs := http.FileServer(http.Dir("static"))
	http.Handle("/static/", http.StripPrefix("/static/", fs))

	// Render the primary dashboard template for the root URL path
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		tmplPath := filepath.Join("templates", "index.html")
		tmpl, err := template.ParseFiles(tmplPath)
		if err != nil {
			log.Printf("Error parsing template: %v", err)
			http.Error(w, "Template file not found", http.StatusInternalServerError)
			return
		}
		
		// Load env configs
		envConfig := loadEnv()
		
		// Render templates with dynamically loaded env configuration
		err = tmpl.Execute(w, envConfig)
		if err != nil {
			log.Printf("Error executing template: %v", err)
			http.Error(w, "Internal Server Error during rendering", http.StatusInternalServerError)
		}
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	
	log.Printf("BuildX Go Frontend Server running on http://localhost:%s\n", port)
	if err := http.ListenAndServe(":"+port, nil); err != nil {
		log.Fatalf("Go frontend server failed: %v", err)
	}
}
