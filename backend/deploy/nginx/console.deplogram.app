# HTTP/HTTPS vhost for the Deplogram console (console.deplogram.app).
# Point console.deplogram.app A → your-server-IP, then run:
#   certbot --nginx -d console.deplogram.app
server {
    server_name console.deplogram.app;

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    listen 443 ssl; # managed by Certbot
    ssl_certificate /etc/letsencrypt/live/console.deplogram.app/fullchain.pem; # managed by Certbot
    ssl_certificate_key /etc/letsencrypt/live/console.deplogram.app/privkey.pem; # managed by Certbot
    include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot

}

server {
    if ($host = console.deplogram.app) {
        return 301 https://$host$request_uri;
    } # managed by Certbot

    listen 80;
    server_name console.deplogram.app;
    return 404; # managed by Certbot
}
