import json

path = r'C:\Users\WANA\.openclaw\openclaw.json'
with open(path, 'r', encoding='utf-8') as f:
    data = json.load(f)

# Clean providers inside models
if 'groq' in data['models']['providers']:
    data['models']['providers']['groq']['models'] = [
        m for m in data['models']['providers']['groq']['models'] if m['id'] == 'qwen-qwq-32b'
    ]

if 'zai' in data['models']['providers']:
    data['models']['providers']['zai']['models'] = [
        m for m in data['models']['providers']['zai']['models'] if m['id'] == 'glm-5.1'
    ]

if 'ollama' in data['models']['providers']:
    data['models']['providers']['ollama']['models'] = [
        m for m in data['models']['providers']['ollama']['models'] if m['id'] == 'qwen3.5:4b'
    ]

if 'stepfun' in data['models']['providers']:
    del data['models']['providers']['stepfun']
if 'openrouter' in data['models']['providers']:
    del data['models']['providers']['openrouter']

# Clean auth
if 'auth' in data:
    if 'profiles' in data['auth']:
        data['auth']['profiles'].pop('openrouter:default', None)
        data['auth']['profiles'].pop('stepfun:default', None)
    if 'order' in data['auth']:
        data['auth']['order'].pop('openrouter', None)
        data['auth']['order'].pop('stepfun', None)

# Clean plugins
if 'entries' in data['plugins']:
    data['plugins']['entries'].pop('openrouter', None)
    data['plugins']['entries'].pop('stepfun', None)

# Clean Agents defaults
if 'agents' in data and 'defaults' in data['agents']:
    defs = data['agents']['defaults']
    
    # Clean fallbacks - setup exactly as described: Primary Qwen local, fallback Zai + Groq
    if 'model' in defs:
        defs['model']['fallbacks'] = [
            'groq/qwen-qwq-32b',
            'zai/glm-5.1'
        ]
    
    # Clean aliases
    if 'models' in defs:
        new_aliases = {}
        for k in ['groq/qwen-qwq-32b', 'zai/glm-5.1']:
            if k in defs['models']:
                new_aliases[k] = defs['models'][k]
        new_aliases['ollama/qwen3.5:4b'] = {'alias': 'ollama-qwen'}
        defs['models'] = new_aliases

with open(path, 'w', encoding='utf-8') as f:
    json.dump(data, f, indent=2)
print("Config cleaned successfully!")
