<?php
// Локальный макет: тот же сайт, но вместо сервера — придуманные показания.
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) !== '/js/source.js') return false;
header('Content-Type: text/javascript; charset=utf-8');
readfile(__DIR__ . '/demo-source.js');
