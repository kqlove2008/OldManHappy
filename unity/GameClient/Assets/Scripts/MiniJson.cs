using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

/// <summary>轻量 JSON 解析/序列化（Dictionary<string,object> / List<object> / string / double / bool / null）。</summary>
public static class MiniJson
{
    public static object Deserialize(string json)
    {
        if (string.IsNullOrEmpty(json)) return null;
        int index = 0;
        return ParseValue(json, ref index);
    }

    public static string Serialize(object obj)
    {
        var sb = new StringBuilder();
        SerializeValue(obj, sb);
        return sb.ToString();
    }

    private static void SkipWs(string s, ref int i)
    {
        while (i < s.Length && char.IsWhiteSpace(s[i])) i++;
    }

    private static object ParseValue(string s, ref int i)
    {
        SkipWs(s, ref i);
        if (i >= s.Length) return null;
        char c = s[i];
        if (c == '{') return ParseObject(s, ref i);
        if (c == '[') return ParseArray(s, ref i);
        if (c == '"') return ParseString(s, ref i);
        if (c == 't' && i + 4 <= s.Length && s.Substring(i, 4) == "true") { i += 4; return true; }
        if (c == 'f' && i + 5 <= s.Length && s.Substring(i, 5) == "false") { i += 5; return false; }
        if (c == 'n' && i + 4 <= s.Length && s.Substring(i, 4) == "null") { i += 4; return null; }
        return ParseNumber(s, ref i);
    }

    private static Dictionary<string, object> ParseObject(string s, ref int i)
    {
        var dict = new Dictionary<string, object>();
        i++; // {
        while (true)
        {
            SkipWs(s, ref i);
            if (i >= s.Length) return dict;
            if (s[i] == '}') { i++; return dict; }
            if (s[i] == ',') { i++; continue; }
            if (s[i] != '"') { i++; continue; }
            string key = ParseString(s, ref i);
            SkipWs(s, ref i);
            if (i < s.Length && s[i] == ':') i++;
            dict[key] = ParseValue(s, ref i);
        }
    }

    private static List<object> ParseArray(string s, ref int i)
    {
        var list = new List<object>();
        i++; // [
        while (true)
        {
            SkipWs(s, ref i);
            if (i >= s.Length) return list;
            if (s[i] == ']') { i++; return list; }
            if (s[i] == ',') { i++; continue; }
            list.Add(ParseValue(s, ref i));
        }
    }

    private static string ParseString(string s, ref int i)
    {
        var sb = new StringBuilder();
        i++; // opening quote
        while (i < s.Length)
        {
            char c = s[i++];
            if (c == '"') break;
            if (c == '\\' && i < s.Length)
            {
                char e = s[i++];
                switch (e)
                {
                    case '"': sb.Append('"'); break;
                    case '\\': sb.Append('\\'); break;
                    case '/': sb.Append('/'); break;
                    case 'b': sb.Append('\b'); break;
                    case 'f': sb.Append('\f'); break;
                    case 'n': sb.Append('\n'); break;
                    case 'r': sb.Append('\r'); break;
                    case 't': sb.Append('\t'); break;
                    case 'u':
                        if (i + 4 <= s.Length)
                        {
                            sb.Append((char)Convert.ToInt32(s.Substring(i, 4), 16));
                            i += 4;
                        }
                        break;
                    default: sb.Append(e); break;
                }
            }
            else sb.Append(c);
        }
        return sb.ToString();
    }

    private static object ParseNumber(string s, ref int i)
    {
        int start = i;
        while (i < s.Length && ("+-0123456789.eE".IndexOf(s[i]) >= 0)) i++;
        if (start == i) { i++; return 0d; }
        double d;
        if (double.TryParse(s.Substring(start, i - start), NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return d;
        return 0d;
    }

    private static void SerializeValue(object v, StringBuilder sb)
    {
        if (v == null) { sb.Append("null"); return; }
        if (v is string) { SerializeString((string)v, sb); return; }
        if (v is bool) { sb.Append((bool)v ? "true" : "false"); return; }
        if (v is int || v is long) { sb.Append(Convert.ToString(v, CultureInfo.InvariantCulture)); return; }
        if (v is float || v is double || v is decimal)
        {
            double d = Convert.ToDouble(v, CultureInfo.InvariantCulture);
            if (double.IsNaN(d) || double.IsInfinity(d)) sb.Append("0");
            else sb.Append(d.ToString("R", CultureInfo.InvariantCulture));
            return;
        }
        var dict = v as IDictionary;
        if (dict != null)
        {
            sb.Append('{');
            bool first = true;
            foreach (DictionaryEntry e in dict)
            {
                if (!first) sb.Append(',');
                first = false;
                SerializeString(Convert.ToString(e.Key, CultureInfo.InvariantCulture), sb);
                sb.Append(':');
                SerializeValue(e.Value, sb);
            }
            sb.Append('}');
            return;
        }
        var list = v as IEnumerable;
        if (list != null)
        {
            sb.Append('[');
            bool first = true;
            foreach (var item in list)
            {
                if (!first) sb.Append(',');
                first = false;
                SerializeValue(item, sb);
            }
            sb.Append(']');
            return;
        }
        SerializeString(v.ToString(), sb);
    }

    private static void SerializeString(string s, StringBuilder sb)
    {
        sb.Append('"');
        foreach (char c in s)
        {
            switch (c)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\b': sb.Append("\\b"); break;
                case '\f': sb.Append("\\f"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4"));
                    else sb.Append(c);
                    break;
            }
        }
        sb.Append('"');
    }

    // ---------- 便捷取值 ----------
    public static Dictionary<string, object> AsDict(object o) { return o as Dictionary<string, object>; }
    public static List<object> AsList(object o) { return o as List<object>; }
    public static string Str(Dictionary<string, object> d, string key, string def = null)
    {
        object v;
        if (d != null && d.TryGetValue(key, out v) && v != null) return v as string ?? Convert.ToString(v, CultureInfo.InvariantCulture);
        return def;
    }
    public static double Num(Dictionary<string, object> d, string key, double def = 0)
    {
        object v;
        if (d != null && d.TryGetValue(key, out v) && v != null)
        {
            if (v is double) return (double)v;
            if (v is int) return (int)v;
            if (v is long) return (long)v;
            double r;
            if (double.TryParse(Convert.ToString(v, CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture, out r)) return r;
        }
        return def;
    }
    public static int Int(Dictionary<string, object> d, string key, int def = 0)
    {
        return (int)Math.Round(Num(d, key, def));
    }
    public static bool Bool(Dictionary<string, object> d, string key, bool def = false)
    {
        object v;
        if (d != null && d.TryGetValue(key, out v) && v != null)
        {
            if (v is bool) return (bool)v;
            if (v is double) return (double)v != 0;
            string s = v as string;
            if (s != null) return s == "true" || s == "1";
        }
        return def;
    }
    public static bool Has(Dictionary<string, object> d, string key)
    {
        object v;
        return d != null && d.TryGetValue(key, out v) && v != null;
    }
}
