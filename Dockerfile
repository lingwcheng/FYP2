FROM php:8.2-apache

# 复制整个项目到网站根目录
COPY . /var/www/html/

# 云端不包含 api/secrets.php，自动生成从环境变量读取 Key 的文件
RUN if [ ! -f /var/www/html/api/secrets.php ]; then \
      printf "<?php\ndefine('GEMINI_API_KEY', getenv('GEMINI_API_KEY') ?: '');\ndefine('GROQ_API_KEY', getenv('GROQ_API_KEY') ?: '');\n" > /var/www/html/api/secrets.php; \
    fi

# 启动时自动绑定 Render 分配的端口
CMD ["sh", "-c", "sed -i \"s/Listen 80/Listen ${PORT:-80}/g\" /etc/apache2/ports.conf && sed -i \"s/:80/:${PORT:-80}/g\" /etc/apache2/sites-available/000-default.conf && apache2-foreground"]