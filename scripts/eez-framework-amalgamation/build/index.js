"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const child_process_1 = require("child_process");
const cleanup_1 = require("./cleanup");
// Try to import local config (optional, not tracked by git)
let LOCAL_OUT_DIR;
try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const localConfig = require("./local.config.js");
    LOCAL_OUT_DIR = localConfig.LOCAL_OUT_DIR;
}
catch (_a) {
    // local.config.ts doesn't exist, skip local copy
}
const DEFINED = [
    "EEZ_FOR_LVGL",
    "EEZ_OPTION_GUI=0",
    "OPTION_SCPI=0"
];
const NOT_DEFINED = [
    "EEZ_PLATFORM_STM32",
    "EEZ_PLATFORM_ESP32",
    "EEZ_PLATFORM_PICO",
    "EEZ_PLATFORM_RASPBERRY",
    "EEZ_PLATFORM_SIMULATOR",
    "EEZ_PLATFORM_SIMULATOR_WIN32",
    "EEZ_DASHBOARD_API",
    "EEZ_STUDIO_FLOW_RUNTIME",
];
////////////////////////////////////////////////////////////////////////////////
const LVGL_INCLUDE1 = `#ifdef LV_LVGL_H_INCLUDE_SIMPLE
    #include "lvgl.h"
    #if LVGL_VERSION_MAJOR > 9 || (LVGL_VERSION_MAJOR == 9 && LVGL_VERSION_MINOR > 1)
        #ifdef __has_include
            #if __has_include("lvgl_private.h")
                #include "lvgl_private.h"
            #elif __has_include("src/lvgl_private.h")
                #include "src/lvgl_private.h"
            #endif
        #endif
    #endif
#else
    #include "lvgl/lvgl.h"
    #if LVGL_VERSION_MAJOR > 9 || (LVGL_VERSION_MAJOR == 9 && LVGL_VERSION_MINOR > 1)
        #include "lvgl/src/lvgl_private.h"
    #endif
#endif
`;
const LVGL_INCLUDE2 = `#if defined(EEZ_FOR_LVGL)
#ifdef LV_LVGL_H_INCLUDE_SIMPLE
#include "lvgl.h"
#else
#include "lvgl/lvgl.h"
#endif
#endif
`;
const OUT_DIR = "../../../release/eez-framework-amalgamation";
////////////////////////////////////////////////////////////////////////////////
const EEZ_FRAMEWORK_PATH = path_1.default.resolve("../../../eez-framework");
const BASE_PATH = path_1.default.resolve(EEZ_FRAMEWORK_PATH + "/src/eez");
const CONFIG = {
    ignore: [
        "fs",
        "gui",
        "libs",
        "platform",
        "core/eeprom.cpp",
        "core/eeprom.h",
        "core/encoder.h",
        "core/hmi.cpp",
        "core/hmi.h",
        "core/keyboard.h",
        "core/mouse.h",
        "core/sound.h",
        "core/step_values.h",
        "flow/dashboard_api.h",
        "flow/dashboard_api.cpp",
        "flow/components/LineChartWidgetComponenent.cpp",
        "flow/components/LineChartWidgetComponenent.h",
        "flow/components/line_chart_widget.h",
        "flow/components/override_style.cpp",
        "flow/components/set_page_direction.cpp",
        "flow/components/show_keyboard.cpp",
        "flow/components/show_keypad.cpp",
        "flow/components/show_message_box.cpp",
        "flow/components/roller_widget.cpp",
        "flow/components/roller_widget.h",
        "flow/components/user_widget.cpp",
        "flow/components/yt_chart_widget.h",
        "flow/components/scope_chart_widget.h",
        "flow/components/show_page.cpp",
        "flow/components/show_page.h"
    ],
    headersFront: ["conf-internal.h"],
    headersCPP: [
        "core/unit.h",
        "core/value_types.h",
        "core/alloc.h",
        "flow/flow_defs_v3.h",
        "core/value.h",
        "core/action.h",
        "core/assets.h",
        "core/debug.h",
        "core/os.h",
        "core/memory.h",
        "core/utf8.h",
        "core/util.h",
        "flow/private.h",
        "flow/components.h",
        "flow/date.h",
        "flow/debugger.h",
        "flow/expression.h",
        "flow/flow.h",
        "flow/hooks.h",
        "flow/operations.h",
        "flow/queue.h",
        "flow/watch_list.h",
        "flow/components/call_action.h",
        "flow/components/input.h",
        "flow/components/lvgl.h",
        "flow/components/lvgl_user_widget.h",
        "flow/components/mqtt.h",
        "flow/components/on_event.h",
        "flow/components/set_variable.h",
        "flow/components/sort_array.h",
        "flow/components/switch.h"
    ],
    headersC: ["core/vars.h", "flow/lvgl_api.h"]
};
////////////////////////////////////////////////////////////////////////////////
function walk(dir, done) {
    var results = [];
    fs_1.default.readdir(dir, function (err, list) {
        if (err)
            return done(err, []);
        var pending = list.length;
        if (!pending)
            return done(null, results);
        list.forEach(function (file) {
            file = path_1.default.resolve(dir, file);
            fs_1.default.stat(file, function (err, stat) {
                if (stat && stat.isDirectory()) {
                    walk(file, function (err, res) {
                        results = results.concat(res);
                        if (!--pending)
                            done(null, results);
                    });
                }
                else {
                    results.push(file);
                    if (!--pending)
                        done(null, results);
                }
            });
        });
    });
}
////////////////////////////////////////////////////////////////////////////////
function removeComments(content) {
    let result = "";
    // remove comments
    let state = "code";
    for (let i = 0; i < content.length; i++) {
        const ch = content[i];
        if (state == "code") {
            if (ch == "/") {
                if (i + 1 < content.length) {
                    if (content[i + 1] == "/") {
                        state = "singleline";
                        i += 1;
                        continue;
                    }
                    else if (content[i + 1] == "*") {
                        state = "multiline";
                        i += 1;
                        continue;
                    }
                }
            }
        }
        else if (state == "singleline") {
            if (ch == "\r" || ch == "\n") {
                state = "code";
            }
            else {
                continue;
            }
        }
        else if (state == "multiline") {
            if (ch == "*") {
                if (i + 1 < content.length) {
                    if (content[i + 1] == "/") {
                        state = "code";
                        i += 1;
                        continue;
                    }
                }
            }
            continue;
        }
        result += ch;
    }
    return result;
}
////////////////////////////////////////////////////////////////////////////////
function removePragmaOnce(content) {
    return content
        .match(/[^\r\n]+/g)
        .filter(line => !line.startsWith("#pragma once"))
        .join("\n");
}
////////////////////////////////////////////////////////////////////////////////
function removeIncludeEez(content) {
    return content
        .match(/[^\r\n]+/g)
        .filter(line => !line.trim().startsWith("#include <eez/") &&
        !line.trim().startsWith('#include "eez/'))
        .join("\n");
}
function removeEmptyLines(content) {
    return content
        .match(/[^\r\n]+/g)
        .filter(line => line.trim() != "")
        .join("\n");
}
////////////////////////////////////////////////////////////////////////////////
function cleanupH(content) {
    content = removeComments(content);
    content = removeIncludeEez(content);
    content = removePragmaOnce(content);
    content = removeEmptyLines(content);
    return content;
}
////////////////////////////////////////////////////////////////////////////////
function cleanupCPP(content) {
    content = removeComments(content);
    content = removeIncludeEez(content);
    content = removeEmptyLines(content);
    return content;
}
////////////////////////////////////////////////////////////////////////////////
function buildAutogenComment() {
    return __awaiter(this, void 0, void 0, function* () {
        const today = new Date();
        const todayStr = `${today.toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric"
        })} ${today.toLocaleTimeString("en-US")}`;
        const eezFrameworkSHA = yield new Promise((resolve, reject) => {
            (0, child_process_1.exec)(`git ls-tree HEAD "${EEZ_FRAMEWORK_PATH}"`, function (error, stdout, stderr) {
                if (error) {
                    reject(error);
                }
                else {
                    let matches = stdout.match(/.+\s+.+\s+(.+)\s+.+/);
                    if (!matches) {
                        reject("no matches in git result");
                    }
                    else if (!matches[1]) {
                        reject("matches[1] is empty in git result");
                    }
                    else {
                        resolve(matches[1]);
                    }
                }
            });
        });
        return `/* Autogenerated on ${todayStr} from eez-framework commit ${eezFrameworkSHA} */`;
    });
}
////////////////////////////////////////////////////////////////////////////////
function buildEezH(files, autogenComment) {
    return __awaiter(this, void 0, void 0, function* () {
        function buildHeader(filePath) {
            result +=
                "\n// -----------------------------------------------------------------------------\n";
            result += `// ${filePath}\n`;
            result +=
                "// -----------------------------------------------------------------------------\n";
            result += files.get(filePath);
        }
        let result = `${autogenComment}
/*
 * eez-framework
 *
 * MIT License
 * Copyright ${new Date().getFullYear()} Envox d.o.o.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
#pragma once

#define EEZ_FOR_LVGL 1
#define EEZ_FOR_LVGL_LZ4_OPTION 1
#define EEZ_FOR_LVGL_SHA256_OPTION 1
#define EEZ_FLOW_QUEUE_SIZE 1000
#define EEZ_FLOW_EVAL_STACK_SIZE 20

#include <lvgl/lvgl.h>
#if LVGL_VERSION_MAJOR > 9 || (LVGL_VERSION_MAJOR == 9 && LVGL_VERSION_MINOR > 1)
#include <lvgl/src/lvgl_private.h>
#endif
`;
        for (const filePath of CONFIG.headersFront) {
            buildHeader(filePath);
        }
        result += `\n#ifdef __cplusplus\n`;
        for (const filePath of CONFIG.headersCPP) {
            buildHeader(filePath);
        }
        result += `\n#endif\n`;
        for (const filePath of CONFIG.headersC) {
            buildHeader(filePath);
        }
        const utf8_H = yield fs_1.default.promises.readFile(BASE_PATH + "/libs/utf8.h", "utf-8");
        result += "\n\n";
        result += utf8_H;
        if (!result.indexOf(LVGL_INCLUDE1)) {
            throw "LVGL_INCLUDE not found";
        }
        result = result.replace(LVGL_INCLUDE1, "");
        while (result.indexOf(LVGL_INCLUDE2) != -1) {
            result = result.replace(LVGL_INCLUDE2, "");
        }
        return (0, cleanup_1.cleanupSourceFile)(result, DEFINED, NOT_DEFINED);
    });
}
////////////////////////////////////////////////////////////////////////////////
function buildEezCPP(files, autogenComment) {
    return __awaiter(this, void 0, void 0, function* () {
        let result = `${autogenComment}
/*
 * eez-framework
 *
 * MIT License
 * Copyright ${new Date().getFullYear()} Envox d.o.o.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
#include "eez-flow.h"
#if EEZ_FOR_LVGL_LZ4_OPTION
#include "eez-flow-lz4.h"
#endif
#if EEZ_FOR_LVGL_SHA256_OPTION
extern "C" {
#include "eez-flow-sha256.h"
}
#endif
`;
        const filePaths = [...files.keys()];
        for (const filePath of filePaths) {
            result +=
                "\n// -----------------------------------------------------------------------------\n";
            result += `// ${filePath}\n`;
            result +=
                "// -----------------------------------------------------------------------------\n";
            result += files.get(filePath);
        }
        while (result.indexOf(LVGL_INCLUDE2) != -1) {
            result = result.replace(LVGL_INCLUDE2, "");
        }
        return (0, cleanup_1.cleanupSourceFile)(result, DEFINED, NOT_DEFINED);
    });
}
////////////////////////////////////////////////////////////////////////////////
walk(BASE_PATH, (err, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (err) {
        console.error(err);
        process.exit(-1);
    }
    const filesAll = results
        .map(path => path.substring(BASE_PATH.length + 1).replace(/\\/g, "/"))
        .filter(path => {
        path = path.toLowerCase();
        return (path.endsWith(".cpp") ||
            path.endsWith(".c") ||
            path.endsWith(".h"));
    })
        .filter(path => CONFIG.ignore.find(ignorePath => path.startsWith(ignorePath)) ==
        undefined);
    filesAll.sort();
    console.log(filesAll);
    let filesH = new Map();
    let filesCPP = new Map();
    for (const filePath of filesAll) {
        const fullPath = BASE_PATH + "/" + filePath;
        let content = yield fs_1.default.promises.readFile(fullPath, "utf-8");
        const isHeader = filePath.toLowerCase().endsWith(".h");
        if (isHeader) {
            // all header files must be declared in advance in CONFIG
            if (CONFIG.headersFront.indexOf(filePath) == -1 &&
                CONFIG.headersC.indexOf(filePath) == -1 &&
                CONFIG.headersCPP.indexOf(filePath) == -1) {
                console.error("unknown header: ", filePath);
                process.exit(-2);
            }
        }
        content = isHeader ? cleanupH(content) : cleanupCPP(content);
        if (isHeader) {
            filesH.set(filePath, content);
        }
        else {
            filesCPP.set(filePath, content);
        }
    }
    // write to OUT_DIR
    yield fs_1.default.promises.rm(OUT_DIR, {
        recursive: true
    });
    yield fs_1.default.promises.mkdir(OUT_DIR, {
        recursive: true
    });
    // write to LOCAL_OUT_DIR if defined
    if (LOCAL_OUT_DIR) {
        yield fs_1.default.promises.rm(LOCAL_OUT_DIR, {
            recursive: true,
            force: true
        });
        yield fs_1.default.promises.mkdir(LOCAL_OUT_DIR, {
            recursive: true
        });
    }
    const autgenComment = yield buildAutogenComment();
    // write eez-flow.h
    const eezFlowH = yield buildEezH(filesH, autgenComment);
    yield fs_1.default.promises.writeFile(OUT_DIR + "/eez-flow.h", eezFlowH);
    if (LOCAL_OUT_DIR) {
        yield fs_1.default.promises.writeFile(LOCAL_OUT_DIR + "/eez-flow.h", eezFlowH);
    }
    // write eez-flow.cpp
    const eezFlowCpp = yield buildEezCPP(filesCPP, autgenComment);
    yield fs_1.default.promises.writeFile(OUT_DIR + "/eez-flow.cpp", eezFlowCpp);
    if (LOCAL_OUT_DIR) {
        yield fs_1.default.promises.writeFile(LOCAL_OUT_DIR + "/eez-flow.cpp", eezFlowCpp);
    }
    // write eez-flow-lz4.c and eez-flow-lz4.h
    let lz4_c = yield fs_1.default.promises.readFile(BASE_PATH + "/libs/lz4/lz4.c", "utf-8");
    lz4_c = lz4_c.split("\n").slice(2, -2).join("\n");
    lz4_c = lz4_c.replace('#include "lz4.h"', '#include "eez-flow-lz4.h"');
    yield fs_1.default.promises.writeFile(OUT_DIR + "/eez-flow-lz4.c", lz4_c, "utf-8");
    yield fs_1.default.promises.cp(BASE_PATH + "/libs/lz4/lz4.h", OUT_DIR + "/eez-flow-lz4.h");
    if (LOCAL_OUT_DIR) {
        yield fs_1.default.promises.writeFile(LOCAL_OUT_DIR + "/eez-flow-lz4.c", lz4_c, "utf-8");
        yield fs_1.default.promises.cp(BASE_PATH + "/libs/lz4/lz4.h", LOCAL_OUT_DIR + "/eez-flow-lz4.h");
    }
    // write eez-flow-sha256.c and eez-flow-sha256.h
    let sha256_c = yield fs_1.default.promises.readFile(BASE_PATH + "/libs/sha256/sha256.c", "utf-8");
    sha256_c = sha256_c.split("\n").slice(2, -2).join("\n");
    sha256_c = sha256_c.replace('#include "sha256.h"', '#include "eez-flow-sha256.h"');
    yield fs_1.default.promises.writeFile(OUT_DIR + "/eez-flow-sha256.c", sha256_c, "utf-8");
    yield fs_1.default.promises.cp(BASE_PATH + "/libs/sha256/sha256.h", OUT_DIR + "/eez-flow-sha256.h");
    if (LOCAL_OUT_DIR) {
        yield fs_1.default.promises.writeFile(LOCAL_OUT_DIR + "/eez-flow-sha256.c", sha256_c, "utf-8");
        yield fs_1.default.promises.cp(BASE_PATH + "/libs/sha256/sha256.h", LOCAL_OUT_DIR + "/eez-flow-sha256.h");
    }
}));
