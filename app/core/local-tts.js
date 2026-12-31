import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

function executableOnPath(name, envPath = process.env.PATH || '') {
  const suffixes = process.platform === 'win32' ? ['', '.exe', '.cmd', '.bat'] : [''];
  for (const folder of envPath.split(path.delimiter).filter(Boolean)) {
    for (const suffix of suffixes) {
      const candidate = path.join(folder, name + suffix);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

export function getPiperConfig(options = {}) {
  const appDir = options.appDir || process.cwd();
  const env = options.env || process.env;
  const exists = options.exists || existsSync;
  const model = env.PIPER_MODEL || path.join(appDir, 'data', 'tts', 'en_US-hifi_tts_92-medium.onnx');
  const modelConfig = `${model}.json`;
  const bundledPython = process.platform === 'win32'
    ? path.join(appDir, 'data', 'tts-runtime', 'Scripts', 'python.exe')
    : path.join(appDir, 'data', 'tts-runtime', 'bin', 'python');
  const python = env.PIPER_PYTHON || (exists(bundledPython) ? bundledPython : process.platform === 'win32' ? 'python' : 'python3');
  const command = env.PIPER_COMMAND || executableOnPath('piper', env.PATH);
  const modelReady = exists(model) && exists(modelConfig);
  const pythonAvailable = !command && spawnSync(python, ['-m', 'piper_tts', '--help'], { stdio: 'ignore', timeout: 5000 }).status === 0;
  const mode = command ? 'binary' : pythonAvailable ? 'python' : null;
  return {
    available: Boolean(mode && modelReady),
    installed: Boolean(mode),
    mode,
    modelPath: model,
    modelName: path.basename(model).replace(/\.onnx$/i, ''),
    modelReady,
    command: command || python,
    python
  };
}

export function piperCommand(config, outputPath, text) {
  if (!config?.available) throw new Error('Yerel Piper ve lisans dosyalarıyla birlikte bir İngilizce ses modeli gerekli.');
  if (config.mode === 'binary') {
    return { command: config.command, args: ['--model', config.modelPath, '--output_file', outputPath], input: `${text}\n` };
  }
  return {
    command: config.python,
    args: ['-m', 'piper_tts', '-m', config.modelPath, '-f', outputPath, '--', text]
  };
}

export function piperBatchCommand(config, inputPath, outputDir) {
  if (!config?.available || config.mode !== 'python') return null;
  return {
    command: config.python,
    args: ['-m', 'piper_tts', '-m', config.modelPath, '--input-file', inputPath, '--output-dir', outputDir]
  };
}
