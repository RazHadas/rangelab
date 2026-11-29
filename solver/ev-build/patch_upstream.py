"""Patches a TexasSolver master checkout so console_solver writes per-hand EVs into dump_result.

1. PCfrSolver::reConvertJson: next to each action node's "strategy", add "evs"
   ({"actions": [...], "evs": {"AhKh": [ev per action, ...], ...}}), with the same suit
   exchange the strategy gets (so isomorphic boards line up).
2. src/console.cpp: master only has main_backup(); make it the real main().
Usage: python patch_upstream.py <path to TexasSolver checkout>"""
import sys, os

root = sys.argv[1]


def patch(rel, old, new):
    p = os.path.join(root, rel)
    s = open(p, encoding="utf-8-sig").read()
    if new in s:
        print("already patched:", rel)
        return
    assert s.count(old) == 1, f"{rel}: expected exactly one match, found {s.count(old)}"
    open(p, "w", encoding="utf-8", newline="\n").write(s.replace(old, new))
    print("patched:", rel)


patch("src/solver/PCfrSolver.cpp",
      '''                this->exchangeRange((*retval)["strategy"]["strategy"],rank1,rank2,one_node);

            }
        }''',
      '''                this->exchangeRange((*retval)["strategy"]["strategy"],rank1,rank2,one_node);

            }
            // RangeLab patch: export the EV of every action for every hand
            json ev_json = trainable->dump_evs();
            for(vector<int> one_exchange:exchange_color_list){
                this->exchangeRange(ev_json["evs"],one_exchange[0],one_exchange[1],one_node);
            }
            (*retval)["evs"] = ev_json;
        }''')

patch("src/console.cpp", "int main_backup(int argc,const char **argv) {", "int main(int argc,const char **argv) {")

# 3. On Windows, qDebug goes to the debugger, not the console, so progress lines like
#    "Total exploitability ..." never reached run_batch. Print them to stdout instead.
patch("src/console.cpp", '#include "include/tools/argparse.hpp"\n',
      '''#include "include/tools/argparse.hpp"
#include <QtGlobal>
#include <cstdio>
static void rangelab_log(QtMsgType, const QMessageLogContext&, const QString& msg) {
    fprintf(stdout, "%s\\n", msg.toLocal8Bit().constData());
    fflush(stdout);
}
''')
patch("src/console.cpp", "int main(int argc,const char **argv) {\n",
      "int main(int argc,const char **argv) {\n    qInstallMessageHandler(rangelab_log);\n")
