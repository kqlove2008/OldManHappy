using System;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

/// <summary>一键生成主场景并构建 WebGL（batchmode: -executeMethod BuildWebGL.Build）。</summary>
public static class BuildWebGL
{
    private const string ScenePath = "Assets/Scenes/Main.unity";
    private const string BuildDir = "Build/WebGL";

    // 创建并引用基础材质资产，确保 Standard 着色器与所需变体被打进 WebGL 包
    private static void EnsureBaseMaterials()
    {
        Directory.CreateDirectory("Assets/Resources/Base");
        EnsureMat("Assets/Resources/Base/standard.mat", "Standard");
        EnsureMat("Assets/Resources/Base/unlit.mat", "Unlit/Texture");
        EnsureMat("Assets/Resources/Base/transparent.mat", "Sprites/Default");
        AssetDatabase.SaveAssets();
        AssetDatabase.Refresh();
    }

    private static void EnsureMat(string path, string shaderName)
    {
        if (File.Exists(path)) return;
        var shader = Shader.Find(shaderName);
        if (shader == null)
        {
            Debug.LogWarning("[BuildWebGL] shader not found: " + shaderName);
            return;
        }
        var mat = new Material(shader);
        AssetDatabase.CreateAsset(mat, path);
    }

    public static void Build()
    {
        try
        {
            Directory.CreateDirectory("Assets/Scenes");
            EnsureBaseMaterials();
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var boot = new GameObject("Bootstrap");
            boot.AddComponent<GameBootstrap>();

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };

            // WebGL 设置：不压缩，避免 nginx 需要额外配置 gzip/brotli 头
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.ExplicitlyThrownExceptionsOnly;
            PlayerSettings.WebGL.template = "APPLICATION:Default";
            PlayerSettings.runInBackground = true;
            PlayerSettings.colorSpace = ColorSpace.Gamma;
            PlayerSettings.stripEngineCode = false;

            var opts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = BuildDir,
                target = BuildTarget.WebGL,
                options = BuildOptions.None
            };
            var report = BuildPipeline.BuildPlayer(opts);
            var summary = report.summary;
            Debug.Log("[BuildWebGL] result=" + summary.result + " size=" + summary.totalSize + " errors=" + summary.totalErrors + " time=" + summary.totalTime);
            if (summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded)
            {
                EditorApplication.Exit(2);
            }
        }
        catch (Exception e)
        {
            Debug.LogError("[BuildWebGL] exception: " + e);
            EditorApplication.Exit(3);
        }
    }
}
