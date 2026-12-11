import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const platform = process.argv[2];
if (!['android', 'ios'].includes(platform)) throw new Error('Use android or ios');
if (platform === 'ios' && process.platform !== 'darwin') throw new Error('iOS native build requires macOS and Xcode.');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const cap = path.resolve('node_modules/@capacitor/cli/bin/capacitor');
const config = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
const firebase = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
const file = platform === 'android' ? 'google-services.json' : 'GoogleService-Info.plist';
const source = path.join('mobile-config', file);
if (!fs.existsSync(source)) throw new Error(`Download ${file} for ${config.appId} from Firebase and save it in mobile-config/.`);
if (platform === 'android') {
  const data = JSON.parse(fs.readFileSync(source, 'utf8'));
  if (data.project_info?.project_id !== firebase.projectId || !data.client?.some(c => c.client_info?.android_client_info?.package_name === config.appId)) throw new Error('Firebase Android project/package does not match capacitor.config.json and firebase-applet-config.json');
} else {
  const data = fs.readFileSync(source, 'utf8');
  for (const v of [config.appId, firebase.projectId]) if (!data.includes(`<string>${v}</string>`)) throw new Error('Firebase iOS project/bundle ID does not match.');
}
function run(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' && cmd === npm });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
function cli(...args) { run(process.execPath, [cap, ...args]); }
function change(file, edit) { const before = fs.readFileSync(file, 'utf8'); const after = edit(before); if (after !== before) fs.writeFileSync(file, after); }
run(npm, ['run', 'mobile:build']);
if (!fs.existsSync(platform)) cli('add', platform, ...(platform === 'ios' ? ['--packagemanager', 'CocoaPods'] : []));
if (platform === 'android') {
  fs.copyFileSync(source, 'android/app/google-services.json');
  change('android/variables.gradle', s => /rgcfaIncludeGoogle\s*=/.test(s) ? s.replace(/rgcfaIncludeGoogle\s*=\s*(true|false)/, 'rgcfaIncludeGoogle = true') : s.replace(/ext\s*\{/, '$&\n    rgcfaIncludeGoogle = true'));
  change('android/app/src/main/AndroidManifest.xml', s => {
    let next = s;
    if (!next.includes('android.permission.RECORD_AUDIO')) next = next.replace('</manifest>', '    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n</manifest>');
    if (!next.includes('android.permission.POST_NOTIFICATIONS')) next = next.replace('</manifest>', '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n</manifest>');
    return next;
  });
  // Replace all generated launcher PNG densities with the original AI artwork.
  const res = 'android/app/src/main/res';
  for (const dir of fs.readdirSync(res)) {
    if (!dir.startsWith('mipmap-')) continue;
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const dest = path.join(res, dir, name);
      const icon = path.join('assets', 'android', dir, name);
      if (fs.existsSync(dest) && fs.existsSync(icon)) fs.copyFileSync(icon, dest);
    }
  }
} else {
  const iosConfig = 'ios/App/App/GoogleService-Info.plist';
  fs.copyFileSync(source, iosConfig);
  const googlePlist = fs.readFileSync(source, 'utf8');
  const reversedId = googlePlist.match(/<key>REVERSED_CLIENT_ID<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
  if (!reversedId || !/^[\w.-]+$/.test(reversedId)) throw new Error('REVERSED_CLIENT_ID missing from GoogleService-Info.plist');
  change('ios/App/App/Info.plist', s => {
    const add = [];
    if (!s.includes('<key>NSMicrophoneUsageDescription</key>')) add.push('<key>NSMicrophoneUsageDescription</key><string>Microphone access for AI voice conversations and reminders.</string>');
    if (!s.includes('<key>CFBundleURLTypes</key>')) add.push(`<key>CFBundleURLTypes</key><array><dict><key>CFBundleTypeRole</key><string>Editor</string><key>CFBundleURLSchemes</key><array><string>${reversedId}</string></array></dict></array>`);
    else if (!s.includes(`<string>${reversedId}</string>`)) console.warn('Add the reversed Google client ID to Xcode > App target > Info > URL Types.');
    return s.replace(/<\/dict>\s*<\/plist>\s*$/, `${add.join('\n')}\n</dict>\n</plist>\n`);
  });
  change('ios/App/Podfile', s => s.includes('CapacitorFirebaseAuthentication/Google') ? s : s.replace(/target ['"]App['"] do/, "$&\n  pod 'CapacitorFirebaseAuthentication/Google', :path => '../../node_modules/@capacitor-firebase/authentication'"));
  const iconDir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
  if (fs.existsSync(iconDir)) {
    fs.copyFileSync('assets/icon.png', path.join(iconDir, 'AppIcon-1024.png'));
    fs.writeFileSync(path.join(iconDir, 'Contents.json'), JSON.stringify({images:[{filename:'AppIcon-1024.png',idiom:'universal',platform:'ios',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));
  }
  console.log('In Xcode, add GoogleService-Info.plist to the App target, verify URL Types, and enable Push Notifications / Background Modes > Remote notifications.');
}
cli('sync', platform);
console.log(`Prepared ${platform}. Open using npm run mobile:open:${platform}.`);
