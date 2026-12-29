import { type ConfigPlugin, withXcodeProject } from 'expo/config-plugins';

/** The lock screen part of the app, as Xcode calls it. */
const name = 'RestWidget';
/** Seen from the "ios" folder. */
const folder = '../modules/rest-timer';
const inWidget = ['widget/RestActivity.swift', 'widget/RestIntents.swift', 'ios/RestActivityAttributes.swift'];
/** The app needs the buttons too, because that's where iOS runs them. */
const inApp = ['widget/RestIntents.swift'];

type Entry = Record<string, unknown>;

/**
 * Adds the rest timer's lock screen part to the iPhone app. iOS runs it apart from the app, so it's a
 * target of its own in the Xcode project. The Swift files stay in this folder.
 */
export const withRestWidget: ConfigPlugin = (config) =>
  withXcodeProject(config, (config) => {
    const project = config.modResults;
    if (project.pbxTargetByName(name)) return config;
    const objects: Record<string, Record<string, Entry | string>> = project.hash.project.objects;
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};

    const app = project.getFirstTarget();
    const settingsOf = (list: string) => {
      const { buildConfigurations } = project.pbxXCConfigurationList()[list];
      return (buildConfigurations as { value: string }[]).map(
        ({ value }) => project.pbxXCBuildConfigurationSection()[value].buildSettings as Entry,
      );
    };
    const appSettings = settingsOf(app.firstTarget.buildConfigurationList)[0]!;

    const widget = project.addTarget(name, 'app_extension', name, `${config.ios?.bundleIdentifier}.${name}`);
    for (const settings of settingsOf(widget.pbxNativeTarget.buildConfigurationList)) {
      Object.assign(settings, {
        INFOPLIST_FILE: `"${folder}/widget/Info.plist"`,
        GENERATE_INFOPLIST_FILE: 'YES',
        INFOPLIST_KEY_CFBundleDisplayName: config.name,
        // The same numbers as the app, or the App Store turns it away.
        MARKETING_VERSION: config.version,
        CURRENT_PROJECT_VERSION: config.ios?.buildNumber ?? '1',
        IPHONEOS_DEPLOYMENT_TARGET: appSettings.IPHONEOS_DEPLOYMENT_TARGET,
        TARGETED_DEVICE_FAMILY: '"1,2"',
        SWIFT_VERSION: '5.0',
        SWIFT_ACTIVE_COMPILATION_CONDITIONS: '"$(inherited) REST_WIDGET"',
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        CODE_SIGN_STYLE: 'Automatic',
        ...(config.ios?.appleTeamId && { DEVELOPMENT_TEAM: config.ios.appleTeamId }),
      });
    }

    for (const phase of ['Sources', 'Frameworks', 'Resources']) {
      project.addBuildPhase([], `PBX${phase}BuildPhase`, phase, widget.uuid);
    }
    const group = project.addPbxGroup([], name, undefined);
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);
    // The library writes what it doesn't know as "undefined".
    for (const entry of [
      objects.PBXGroup![group.uuid],
      objects.PBXFileReference![widget.pbxNativeTarget.productReference],
    ]) {
      for (const [key, value] of Object.entries(entry!)) if (value === undefined) delete (entry as Entry)[key];
    }
    const files = new Map<string, string>();
    const addTo = (target: string, file: string) => {
      const called = file.split('/').at(-1)!;
      const ref = files.get(file) ?? project.generateUuid();
      if (!files.has(file)) {
        files.set(file, ref);
        objects.PBXFileReference![ref] = {
          isa: 'PBXFileReference',
          lastKnownFileType: 'sourcecode.swift',
          name: called,
          path: `"${folder}/${file}"`,
          sourceTree: 'SOURCE_ROOT',
        };
        objects.PBXFileReference![`${ref}_comment`] = called;
        project.getPBXGroupByKey(group.uuid)!.children.push({ value: ref, comment: called });
      }
      const use = project.generateUuid();
      const comment = `${called} in Sources`;
      objects.PBXBuildFile![use] = { isa: 'PBXBuildFile', fileRef: ref, fileRef_comment: called };
      objects.PBXBuildFile![`${use}_comment`] = comment;
      project.pbxSourcesBuildPhaseObj(target).files.push({ value: use, comment });
    };
    inWidget.forEach((file) => addTo(widget.uuid, file));
    inApp.forEach((file) => addTo(app.uuid, file));
    return config;
  });
