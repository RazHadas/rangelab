"""Patches a TexasSolver *console-branch* checkout so console_solver writes per-hand EVs.

The EV code is ported from TexasSolver master (where the GUI uses it):
1. Trainable: optional setEv()/dump_evs() (default: nothing), implemented by DiscountedCfrTrainable,
   which keeps the latest EV of every action for every hand.
2. PCfrSolver::cfr: every print_interval iterations, store each action's utility for each hand,
   normalised by the opponent's reach (the same formula as master), i.e. the EV in chips (bb here).
3. PCfrSolver::reConvertJson: write "evs" ({"actions": [...], "evs": {"AhKh": [...]}}) next to
   each action node's "strategy", with the same suit exchange.
Usage: python patch_upstream.py <path to TexasSolver console-branch checkout>"""
import sys, os

root = sys.argv[1]


def patch(rel, old, new):
    p = os.path.join(root, rel)
    s = open(p, encoding="utf-8-sig").read()
    if new in s:
        print("already patched:", rel)
        return
    assert s.count(old) == 1, f"{rel}: expected exactly one match for {old[:60]!r}, found {s.count(old)}"
    open(p, "w", encoding="utf-8", newline="\n").write(s.replace(old, new))
    print("patched:", rel)


# 1. Trainable interface (non-pure, so CfrPlusTrainable needs no change)
patch("include/trainable/Trainable.h",
      "    virtual TrainableType get_type() = 0;",
      """    virtual TrainableType get_type() = 0;
    virtual void setEv(const vector<float>& evs) {}   // RangeLab EV export
    virtual json dump_evs() { return json(); }""")

patch("include/trainable/DiscountedCfrTrainable.h",
      "    vector<float> cum_r_plus;\n",
      "    vector<float> cum_r_plus;\n    vector<float> evs;   // RangeLab EV export: [action * card_number + hand]\n")
patch("include/trainable/DiscountedCfrTrainable.h",
      "    const vector<float> getcurrentStrategy() override;\n",
      "    const vector<float> getcurrentStrategy() override;\n    void setEv(const vector<float>& evs) override;\n    json dump_evs() override;\n")

patch("src/trainable/DiscountedCfrTrainable.cpp",
      "    this->r_plus_sum = vector<float>(this->card_number);\n",
      "    this->r_plus_sum = vector<float>(this->card_number);\n    this->evs = vector<float>(this->action_number * this->card_number, 0.0);\n")
patch("src/trainable/DiscountedCfrTrainable.cpp",
      "Trainable::TrainableType DiscountedCfrTrainable::get_type() {",
      """void DiscountedCfrTrainable::setEv(const vector<float>& new_evs) {
    if (new_evs.size() != this->evs.size()) throw runtime_error("size mismatch in DiscountedCfrTrainable::setEv");
    for (std::size_t i = 0; i < new_evs.size(); i++) if (new_evs[i] == new_evs[i]) this->evs[i] = new_evs[i];  // skip NaN
}

json DiscountedCfrTrainable::dump_evs() {
    json hands;
    vector<string> actions_str;
    for (GameActions& one_action : action_node.getActions()) actions_str.push_back(one_action.toString());
    for (std::size_t i = 0; i < this->privateCards->size(); i++) {
        vector<float> one_evs(this->action_number);
        for (int j = 0; j < this->action_number; j++) one_evs[j] = this->evs[j * this->privateCards->size() + i];
        hands[fmt::format("{}", (*this->privateCards)[i].toString())] = one_evs;
    }
    json retjson;
    retjson["actions"] = std::move(actions_str);
    retjson["evs"] = std::move(hands);
    return retjson;
}

Trainable::TrainableType DiscountedCfrTrainable::get_type() {""")

# 2. collect EVs during solving (same formula as master's PCfrSolver::cfr)
patch("src/solver/PCfrSolver.cpp",
      """                    } else {
                        one_trainable->copyStrategy(standard_trainable);
                    }
                }
            }
        }
    }
    return payoffs;""",
      """                    } else {
                        one_trainable->copyStrategy(standard_trainable);
                    }
                }
            }
        }

        // RangeLab EV export: every print_interval iterations, store each action's EV per hand
        if (iter % this->print_interval == 0) {
            int oppo = 1 - player;
            float oppo_sum = 0;
            vector<float> oppo_card_sum(52, 0);
            const vector<PrivateCards>& oppo_hand = playerHands(oppo);
            for (std::size_t i = 0; i < oppo_hand.size(); i++) {
                oppo_card_sum[oppo_hand[i].card1] += reach_probs[i];
                oppo_card_sum[oppo_hand[i].card2] += reach_probs[i];
                oppo_sum += reach_probs[i];
            }
            const vector<PrivateCards>& player_hand = playerHands(player);
            vector<float> evs(actions.size() * node_player_private_cards.size(), 0.0);
            for (std::size_t action_id = 0; action_id < actions.size(); action_id++) {
                for (std::size_t hand_id = 0; hand_id < node_player_private_cards.size(); hand_id++) {
                    int oppo_same_card_ind = this->pcm.indPlayer2Player(player, oppo, hand_id);
                    float plus_reach_prob = oppo_same_card_ind == -1 ? 0 : reach_probs[oppo_same_card_ind];
                    const PrivateCards& one_player_hand = player_hand[hand_id];
                    float rp_sum = oppo_sum - oppo_card_sum[one_player_hand.card1]
                                   - oppo_card_sum[one_player_hand.card2] + plus_reach_prob;
                    evs[hand_id + action_id * node_player_private_cards.size()] = all_action_utility[action_id][hand_id] / rp_sum;
                }
            }
            trainable->setEv(evs);
        }
    }
    return payoffs;""")

# 3. export next to "strategy"
patch("src/solver/PCfrSolver.cpp",
      """            PCfrSolver::filterColliding((*retval)["strategy"],current_board_long);
        }""",
      """            PCfrSolver::filterColliding((*retval)["strategy"],current_board_long);
            // RangeLab EV export (hands that collide with the board are dropped later by process.py)
            json ev_json = trainable->dump_evs();
            for(vector<int> one_exchange:exchange_color_list){
                this->exchangeRange(ev_json["evs"],one_exchange[0],one_exchange[1],one_node);
            }
            (*retval)["evs"] = ev_json;
        }""")
