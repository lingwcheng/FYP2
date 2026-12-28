<?php
// api/ai_handler.php —— Stable Dual-AI Backend (Gemini 3.5 Flash-Lite + Groq GPT-OSS 120B)
// 已加入：Gemini responseSchema 强制 JSON + 503/429 自动重试 + Groq GPT-OSS 120B 跨厂商容灾兜底
header('Content-Type: application/json; charset=utf-8');
set_time_limit(180);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed. Use POST.']);
    exit;
}

$secretsPath = __DIR__ . '/secrets.php';
if (!file_exists($secretsPath)) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Missing api/secrets.php file.']);
    exit;
}
require_once $secretsPath;

if (
    !defined('GEMINI_API_KEY') || !defined('GROQ_API_KEY') ||
    strpos(GEMINI_API_KEY, '把你的') !== false ||
    strpos(GROQ_API_KEY, '把你的') !== false ||
    GEMINI_API_KEY === 'your_gemini_api_key_here' ||
    GROQ_API_KEY === 'your_groq_api_key_here'
) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Please paste your real GEMINI_API_KEY and GROQ_API_KEY into api/secrets.php first.']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
if (!$input) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Invalid JSON request body.']);
    exit;
}

$subject    = trim($input['subject'] ?? 'Mathematics');
$grade      = trim($input['grade'] ?? 'Standard 6');
$tags       = is_array($input['tags'] ?? null) ? $input['tags'] : [];
$difficulty = trim($input['difficulty'] ?? 'Mixed');
$count      = max(1, min(15, intval($input['count'] ?? 3)));

if (empty($tags)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'At least one KSSR tag is required.']);
    exit;
}

function callJsonApi(string $url, array $headers, array $payload, int $timeoutSec = 55, int $maxRetries = 3): array {
    $headers[] = 'Expect:';
    $lastException = null;

    for ($attempt = 1; $attempt <= $maxRetries; $attempt++) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE),
            CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
            CURLOPT_CONNECTTIMEOUT => 12,
            CURLOPT_TIMEOUT        => $timeoutSec,
        ]);
        $raw      = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr  = curl_error($ch);
        curl_close($ch);

        if ($curlErr) {
            $lastException = new Exception("Network cURL error: " . $curlErr, 0);
            if ($attempt < $maxRetries) {
                usleep(1200000 * $attempt);
                continue;
            }
            throw $lastException;
        }

        $decoded = json_decode($raw, true);
        if ($httpCode >= 400) {
            $apiMsg = $decoded['error']['message'] ?? substr((string)$raw, 0, 300);
            $lastException = new Exception("API HTTP {$httpCode}: {$apiMsg}", $httpCode);
            if (in_array($httpCode, [429, 500, 502, 503, 504], true) && $attempt < $maxRetries) {
                usleep(1500000 * $attempt);
                continue;
            }
            throw $lastException;
        }

        return $decoded ?: [];
    }

    throw $lastException ?: new Exception("Unknown API error");
}

function extractJsonObject(string $text): array {
    $clean = trim($text);
    $clean = preg_replace('/^\xEF\xBB\xBF/', '', $clean);
    $clean = preg_replace('/^```(?:json)?\s*/i', '', $clean);$clean = preg_replace('/\s*```$/', '', $clean);
    $clean = trim($clean);

    $tryDecode = function (string $str) {
        $data = json_decode($str, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($data)) {
            return $data;
        }
        $fixed = preg_replace('/,\s*([}\]])/', '$1', $str);
        $fixed = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $fixed);
        $data = json_decode($fixed, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($data)) {
            return $data;
        }
        return null;
    };

    if (($parsed = $tryDecode($clean)) !== null) {
        return $parsed;
    }

    $start = strpos($clean, '{');
    $end   = strrpos($clean, '}');
    if ($start !== false && $end !== false && $end > $start) {
        $sub = substr($clean, $start, $end - $start + 1);
        if (($parsed = $tryDecode($sub)) !== null) {
            return $parsed;
        }
    }

    $tail = strlen($clean) > 120 ? '...' . substr($clean, -120) : $clean;
    throw new Exception("Invalid JSON (" . json_last_error_msg() . "): " . $tail);
}

function runGeminiDraft(string $prompt): array {
    $modelId = 'gemini-3.5-flash-lite';
    $url     = "https://generativelanguage.googleapis.com/v1beta/models/{$modelId}:generateContent?key=" . urlencode(GEMINI_API_KEY);

    $responseSchema = [
        'type'       => 'OBJECT',
        'properties' => [
            'questions' => [
                'type'  => 'ARRAY',
                'items' => [
                    'type'       => 'OBJECT',
                    'properties' => [
                        'tag'          => ['type' => 'STRING'],
                        'difficulty'   => ['type' => 'STRING'],
                        'questionText' => ['type' => 'STRING'],
                        'options'      => [
                            'type'  => 'ARRAY',
                            'items' => ['type' => 'STRING']
                        ],
                        'correctIndex' => ['type' => 'INTEGER'],
                        'explanation'  => ['type' => 'STRING']
                    ],
                    'required' => ['tag', 'difficulty', 'questionText', 'options', 'correctIndex', 'explanation']
                ]
            ]
        ],
        'required' => ['questions']
    ];

    $configs = [
        ['thinkingConfig' => ['thinkingLevel' => 'MINIMAL'], 'responseSchema' => $responseSchema],
        ['thinkingConfig' => ['thinkingBudget' => 0],        'responseSchema' => $responseSchema],
        ['thinkingConfig' => null,                           'responseSchema' => $responseSchema],
        ['thinkingConfig' => null,                           'responseSchema' => null],
    ];

    $lastErr = null;

    // 遇到偶发 Invalid JSON 或截断时，原地重试最多 2 次
    for ($jsonAttempt = 1; $jsonAttempt <= 2; $jsonAttempt++) {
        try {
            $res = null;
            foreach ($configs as $cfg) {
                $genConfig = [
                    'temperature'      => 0.6,
                    'maxOutputTokens'  => 8192,
                    'responseMimeType' => 'application/json'
                ];
                if ($cfg['thinkingConfig'] !== null) {
                    $genConfig['thinkingConfig'] = $cfg['thinkingConfig'];
                }
                if ($cfg['responseSchema'] !== null) {
                    $genConfig['responseSchema'] = $cfg['responseSchema'];
                }

                $payload = [
                    'contents' => [
                        ['role' => 'user', 'parts' => [['text' => $prompt]]]
                    ],
                    'generationConfig' => $genConfig
                ];

                try {
                    $res = callJsonApi($url, ['Content-Type: application/json'], $payload, 50, 2);
                    break;
                } catch (Exception $ex) {
                    $lastErr = $ex;
                    if ($ex->getCode() !== 400) {
                        throw $ex;
                    }
                }
            }

            if (!$res) {
                throw $lastErr ?: new Exception("Gemini returned no response.");
            }

            $parts = $res['candidates'][0]['content']['parts'] ?? [];
            $text  = '';
            foreach ($parts as $p) {
                if (!empty($p['thought'])) continue;
                if (isset($p['text'])) {
                    $text .= $p['text'];
                }
            }
            if (!$text) {
                $finish = $res['candidates'][0]['finishReason'] ?? 'UNKNOWN';
                throw new Exception("Gemini returned empty text (finishReason: {$finish}).");
            }

            $parsed = extractJsonObject($text);
            $list   = $parsed['questions'] ?? [];
            if (empty($list)) {
                throw new Exception("Gemini did not return any questions.");
            }
            return $list;
        } catch (Exception $ex) {
            $lastErr = $ex;
            if ($jsonAttempt < 2 && strpos($ex->getMessage(), 'Invalid JSON') !== false) {
                usleep(600000);
                continue;
            }
            throw $ex;
        }
    }

    throw $lastErr ?: new Exception("Gemini generation failed.");
}

function runGroqGptOss(string $systemMsg, string $userPrompt, float $temperature = 0.2, int $maxRetries = 2): array {
    $url = 'https://api.groq.com/openai/v1/chat/completions';
    $headers = [
        'Content-Type: application/json',
        'Authorization: Bearer ' . GROQ_API_KEY
    ];

    $basePayload = [
        'model'       => 'openai/gpt-oss-120b',
        'temperature' => $temperature,
        'max_tokens'  => 4096,
        'messages'    => [
            ['role' => 'system', 'content' => $systemMsg],
            ['role' => 'user',   'content' => $userPrompt]
        ]
    ];

    $variants = [
        array_merge($basePayload, ['reasoning_effort' => 'low', 'response_format' => ['type' => 'json_object']]),
        array_merge($basePayload, ['response_format' => ['type' => 'json_object']]),
        $basePayload
    ];

    $lastErr = null;
    for ($jsonAttempt = 1; $jsonAttempt <= 2; $jsonAttempt++) {
        try {
            $res = null;
            foreach ($variants as $payload) {
                try {
                    $res = callJsonApi($url, $headers, $payload, 55, $maxRetries);
                    break;
                } catch (Exception $ex) {
                    $lastErr = $ex;
                    if ($ex->getCode() !== 400) {
                        throw $ex;
                    }
                }
            }

            if (!$res) {
                throw $lastErr ?: new Exception("Groq returned no response.");
            }

            $text = $res['choices'][0]['message']['content'] ?? '';
            if (!$text) {
                throw new Exception("Groq returned an empty response.");
            }

            $parsed = extractJsonObject($text);
            $list   = $parsed['questions'] ?? [];
            if (empty($list)) {
                throw new Exception("Groq did not return any questions.");
            }
            return $list;
        } catch (Exception $ex) {
            $lastErr = $ex;
            if ($jsonAttempt < 2 && strpos($ex->getMessage(), 'Invalid JSON') !== false) {
                usleep(600000);
                continue;
            }
            throw $ex;
        }
    }

    throw $lastErr ?: new Exception("Groq request failed.");
}

try {
    $tagsListStr  = implode(', ', $tags);
    $fallbackUsed = false;

    // =========================================================================
    // 阶段 1：Gemini 3.5 Flash-Lite 出题（若 503/失败，自动切 Groq GPT-OSS 120B 兜底）
    // =========================================================================
    $t1 = microtime(true);

    $genPrompt = <<<PROMPT
You are a Malaysian KSSR primary school teacher.
Generate exactly {$count} multiple-choice questions for {$grade} {$subject}.
Target tags (distribute evenly): {$tagsListStr}
Difficulty: {$difficulty} (if Mixed, vary across Easy, Medium, Hard, KBAT).

Rules:
1. Follow Malaysia KSSR {$grade} {$subject} syllabus and use Malaysian units/currency (RM, cm, m, km, g, kg, ml, l).
2. Keep each questionText clear and concise (1-3 sentences, even for KBAT scenarios).
3. Exactly 4 distinct options without "A./B./C./D." prefixes.
4. "correctIndex" is integer 0-3. "tag" must exactly match one of: {$tagsListStr}.
5. Keep "explanation" concise (1-2 sentences).
6. Return ONLY a valid JSON object:
{"questions":[{"tag":"","difficulty":"Easy|Medium|Hard|KBAT","questionText":"","options":["","","",""],"correctIndex":0,"explanation":""}]}
PROMPT;

    $draftList      = [];
    $generatorLabel = 'Gemini 3.5 Flash-Lite';
    $stage1Errs     = [];

    try {
        $draftList = runGeminiDraft($genPrompt);
    } catch (Exception $e1) {
        $stage1Errs[] = 'Gemini 3.5 Flash-Lite: ' . $e1->getMessage();
        // 自动切换 Groq GPT-OSS 120B 兜底出题
        try {
            $draftList = runGroqGptOss(
                'You are a Malaysian KSSR STEM primary school teacher. Reply with a valid JSON object only.',
                $genPrompt,
                0.6,
                2
            );
            $generatorLabel = 'GPT-OSS 120B (Groq Fallback)';
            $fallbackUsed   = true;
        } catch (Exception $e2) {
            $stage1Errs[] = 'Groq GPT-OSS 120B: ' . $e2->getMessage();
            throw new Exception('[Stage 1 Failed] ' . implode(' | ', $stage1Errs));
        }
    }

    $geminiTime = round(microtime(true) - $t1, 2);

    // =========================================================================
    // 阶段 2：Groq GPT-OSS 120B 独立交叉审题与验算（极端繁忙时保留草稿供老师审核）
    // =========================================================================
    $t2 = microtime(true);
    $draftJsonStr = json_encode($draftList, JSON_UNESCAPED_UNICODE);

    $verifyPrompt = <<<PROMPT
Verify these drafted Malaysia KSSR {$grade} {$subject} MCQs:
{$draftJsonStr}

For each question:
1. Independently re-solve math or verify science accuracy and KSSR alignment.
2. Confirm "correctIndex" (0-3) matches the exact right option. If ANY error exists, fix it directly and set "verificationStatus" to "Verified & Corrected"; otherwise set "Verified".
3. Add a concise 1-sentence "reviewNotes" (max 25 words).

Return ONLY a valid JSON object:
{"questions":[{"tag":"","difficulty":"Easy|Medium|Hard|KBAT","questionText":"","options":["","","",""],"correctIndex":0,"explanation":"","verificationStatus":"Verified","reviewNotes":""}]}
PROMPT;

    $finalList     = [];
    $reviewerLabel = 'GPT-OSS 120B (Groq)';

    try {
        $finalList = runGroqGptOss(
            'You are a KSSR STEM exam verifier. Reply with a valid JSON object only.',
            $verifyPrompt,
            0.2,
            2
        );
    } catch (Exception $ex) {
        $fallbackUsed  = true;
        $reviewerLabel = 'Teacher Review (Verifier Busy)';
        $finalList     = array_map(function ($q) {
            $q['verificationStatus'] = 'Pending Verification';
            $q['reviewNotes']        = 'Verifier API temporarily busy; please review manually before approving.';
            return $q;
        }, $draftList);
    }

    $groqTime = round(microtime(true) - $t2, 2);

    $sanitized = [];
    foreach ($finalList as $idx => $item) {
        $opts = is_array($item['options'] ?? null) ? array_values($item['options']) : [];
        if (count($opts) < 4) continue;
        $opts = array_slice(array_map('strval', $opts), 0, 4);

        $cIdx = intval($item['correctIndex'] ?? 0);
        if ($cIdx < 0 || $cIdx > 3) $cIdx = 0;

        $sanitized[] = [
            'tag'                => (string)($item['tag'] ?? $tags[$idx % count($tags)]),
            'difficulty'         => (string)($item['difficulty'] ?? 'Medium'),
            'questionText'       => trim((string)($item['questionText'] ?? '')),
            'options'            => $opts,
            'correctIndex'       => $cIdx,
            'explanation'        => trim((string)($item['explanation'] ?? '')),
            'verificationStatus' => (string)($item['verificationStatus'] ?? 'Verified'),
            'reviewNotes'        => trim((string)($item['reviewNotes'] ?? 'Independently verified for KSSR accuracy.'))
        ];
    }

    echo json_encode([
        'success'        => true,
        'fallbackUsed'   => $fallbackUsed,
        'generatorModel' => $generatorLabel,
        'reviewerModel'  => $reviewerLabel,
        'timings'        => [
            'geminiSec' => $geminiTime,
            'groqSec'   => $groqTime
        ],
        'questions'      => $sanitized
    ], JSON_UNESCAPED_UNICODE);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error'   => $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}