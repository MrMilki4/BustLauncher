/**
 * Smoke tests for the launcher core. Run after `npm run build:electron`:
 *   npm run test:core
 *
 * Verifies: manifest access for all 4 supported versions, offline UUID
 * algorithm, launch argument building (incl. Ely.by javaagent), rule
 * evaluation, Java version parsing/selection, Ely.by error handling and
 * the renderer MD5 implementation.
 */
const assert = require('assert');
const path = require('path');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');

const { getManifest, getVersionJson } = require('../electron/core/manifest.js');
const { buildArguments } = require('../electron/core/launcher.js');
const { offlineUuid, elyAuthenticate } = require('../electron/core/auth.js');
const { ruleAllows, mavenPath } = require('../electron/core/installer.js');
const { parseJavaVersion, selectJava, detectJavas } = require('../electron/core/java.js');

const VERSIONS = ['1.16.5', '1.21.1', '1.21.11', '26.1.2'];
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bust-smoke-'));

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${name}\n      ${err && err.message}`);
  }
}

(async () => {
  console.log('Bust Launcher core smoke tests\n');

  await test('manifest contains all 4 supported versions', async () => {
    const manifest = await getManifest(true);
    for (const id of VERSIONS) {
      const entry = manifest.versions.find((v) => v.id === id);
      assert.ok(entry, `${id} missing from manifest`);
      assert.strictEqual(entry.type, 'release');
    }
  });

  await test('offline UUID matches vanilla algorithm', () => {
    for (const name of ['Notch', 'Steve', 'Evgeniy', 'Test_123']) {
      const md5 = crypto.createHash('md5').update('OfflinePlayer:' + name).digest();
      md5[6] = (md5[6] & 0x0f) | 0x30;
      md5[8] = (md5[8] & 0x3f) | 0x80;
      const h = md5.toString('hex');
      const expected = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
      assert.strictEqual(offlineUuid(name), expected, `uuid mismatch for ${name}`);
    }
  });

  for (const id of VERSIONS) {
    await test(`buildArguments for ${id} (offline)`, async () => {
      const json = await getVersionJson(id, root);
      const cfg = {
        gameDir: root,
        versionId: id,
        versionJson: json,
        profile: { type: 'offline', username: 'Tester', uuid: offlineUuid('Tester'), accessToken: '0' },
        javaPath: 'java',
        memory: { min: 1024, max: 4096 },
        jvmArgs: ['-XX:+UseG1GC'],
        resolution: { width: 1280, height: 720 },
        fullscreen: false,
        authlibJar: null,
      };
      const built = buildArguments(cfg);
      assert.strictEqual(built.mainClass, 'net.minecraft.client.main.Main');
      assert.ok(built.jvm.includes('-Xmx4096M'), 'missing -Xmx');
      assert.ok(built.jvm.includes('-XX:+UseG1GC'), 'missing user jvm arg');
      assert.ok(built.jvm.some((a) => a.startsWith('-Djava.library.path=')), 'missing natives dir');
      assert.ok(built.jvm.includes('-cp'), 'missing -cp');
      assert.ok(built.classpath.length > 10, 'classpath too short');
      assert.ok(built.game.includes('--username'), 'missing --username');
      assert.ok(built.game.includes('Tester'), 'missing player name');
      assert.ok(built.game.includes('--width') && built.game.includes('1280'), 'missing resolution');
      assert.ok(!built.game.includes('--demo'), 'demo flag leaked');
      assert.ok(!built.game.includes('--quickPlayPath'), 'quick play leaked');
      assert.ok(!built.jvm.some((a) => a.includes('${')), 'unresolved jvm substitution');
      assert.ok(!built.game.some((a) => a.includes('${')), 'unresolved game substitution');
      const requiredJava = json.javaVersion ? json.javaVersion.majorVersion : 8;
      console.log(`      ${id}: java ${requiredJava}, ${built.classpath.length} classpath entries, ${built.game.length} game args`);
    });
  }

  await test('buildArguments for 1.21.11 (Ely.by + authlib-injector)', async () => {
    const json = await getVersionJson('1.21.11', root);
    const built = buildArguments({
      gameDir: root,
      instanceDir: path.join(root, 'instances', 'test'),
      versionId: '1.21.11',
      versionJson: json,
      profile: { type: 'elyby', username: 'ElyUser', uuid: '12345678-1234-1234-1234-123456789abc', accessToken: 'ely-token' },
      javaPath: 'java',
      memory: { min: 1024, max: 4096 },
      resolution: { width: 854, height: 480 },
      authlibJar: 'C:/cache/authlib-injector.jar',
    });
    const agent = built.jvm.find((a) => a.startsWith('-javaagent:'));
    assert.ok(agent, 'missing javaagent');
    assert.ok(agent.endsWith('=ely.by'), 'javaagent must use ely.by shorthand');
    assert.ok(built.game.includes('ely-token'), 'missing access token');
    // --userType is only present when the version JSON declares it
    // (Mojang removed it in newer versions such as 1.21.11).
    if (JSON.stringify(json.arguments.game).includes('user_type')) {
      assert.ok(built.game.includes('mojang'), 'ely user type must be mojang');
    }
    const gameDirIdx = built.game.indexOf('--gameDir');
    assert.strictEqual(built.game[gameDirIdx + 1], path.join(root, 'instances', 'test'), 'instance dir not applied');
    assert.ok(built.jvm.some((a) => a.includes(path.join(root, 'natives'))), 'natives must resolve from shared root');
  });

  await test('rule evaluation', () => {
    assert.strictEqual(ruleAllows(undefined), true);
    assert.strictEqual(ruleAllows([]), true);
    assert.strictEqual(ruleAllows([{ action: 'allow', os: { name: 'windows' } }]), process.platform === 'win32');
    assert.strictEqual(ruleAllows([{ action: 'allow', os: { name: 'osx' } }]), process.platform === 'darwin');
    assert.strictEqual(ruleAllows([{ action: 'allow', features: { is_demo_user: true } }]), false);
    assert.strictEqual(ruleAllows([{ action: 'allow' }, { action: 'disallow', os: { name: 'windows' } }]), process.platform !== 'win32');
  });

  await test('maven path mapping', () => {
    assert.strictEqual(mavenPath('com.mojang:authlib:1.5.25'), 'com/mojang/authlib/1.5.25/authlib-1.5.25.jar');
    assert.strictEqual(mavenPath('org.lwjgl:lwjgl:3.3.3:natives-windows'), 'org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar');
  });

  await test('java version parsing & selection', () => {
    assert.strictEqual(parseJavaVersion('openjdk version "1.8.0_402"').major, 8);
    assert.strictEqual(parseJavaVersion('openjdk version "11.0.22" 2024-01-16').major, 11);
    assert.strictEqual(parseJavaVersion('openjdk version "21.0.2" 2024-01-16').major, 21);
    assert.strictEqual(parseJavaVersion('openjdk version "25" 2025-09-16').major, 25);
    assert.strictEqual(parseJavaVersion('garbage'), null);
    const javas = [
      { path: 'a', major: 8, version: '1.8.0_402' },
      { path: 'b', major: 21, version: '21.0.2' },
    ];
    assert.strictEqual(selectJava(javas, 21).path, 'b');
    assert.strictEqual(selectJava(javas, 8).path, 'a');
    assert.strictEqual(selectJava(javas, 25), null);
  });

  await test('detect installed Javas (informational)', async () => {
    const detected = await detectJavas();
    console.log('      detected: ' + (detected.map((j) => `Java ${j.major} (${j.path})`).join(' | ') || 'none'));
  });

  await test('Ely.by rejects invalid credentials with proper error', async () => {
    try {
      await elyAuthenticate('definitely-not-a-user-xyz-123', 'wrong-password');
      assert.fail('expected an auth error');
    } catch (err) {
      assert.ok(err.code, 'error must carry a code');
      assert.ok(/credentials|password|invalid/i.test(err.message), 'unexpected message: ' + err.message);
      console.log(`      ely.by responded: [${err.code}] ${err.message}`);
    }
  });

  await test('renderer MD5 matches node crypto', async () => {
    const { md5, offlineUuid: rendererUuid } = await import('../src/utils/md5.ts');
    for (const s of ['OfflinePlayer:Notch', 'hello world', '', 'a'.repeat(200)]) {
      const actual = Buffer.from(md5(s)).toString('hex');
      const expected = crypto.createHash('md5').update(s).digest('hex');
      assert.strictEqual(actual, expected, `md5 mismatch for input length ${s.length}`);
    }
    assert.strictEqual(rendererUuid('Notch'), offlineUuid('Notch'));
  });

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  fs.rmSync(root, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});