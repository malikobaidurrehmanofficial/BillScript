from decimal import Decimal

from compiler.intermediate_code import IRInstruction


class Optimizer:
    """Small, transparent IR optimizer suitable for teaching demonstrations."""

    def __init__(self, instructions):
        self.instructions = instructions

    @staticmethod
    def _value(operand, constants):
        if isinstance(operand, Decimal):
            return operand
        return constants.get(operand)

    def optimize(self):
        optimized = []
        constants = {}
        aliases = {}

        def resolve(value):
            seen = set()
            while isinstance(value, str) and value in aliases and value not in seen:
                seen.add(value)
                value = aliases[value]
            return value

        for ins in self.instructions:
            args = tuple(resolve(a) for a in ins.args)
            opcode = ins.opcode
            result = ins.result

            if opcode == "LOAD_CONST" and result:
                constants[result] = args[0]
                aliases.pop(result, None)
                optimized.append(IRInstruction(opcode, args, result, ins.line))
                continue

            if opcode == "MOVE" and result:
                source = resolve(args[0])
                aliases[result] = source
                if source in constants:
                    constants[result] = constants[source]
                optimized.append(IRInstruction("MOVE", (source,), result, ins.line))
                continue

            if opcode in {"ADD", "SUB", "MUL", "DIV"} and result:
                left, right = args
                left_value = self._value(left, constants)
                right_value = self._value(right, constants)
                folded = None
                if left_value is not None and right_value is not None:
                    if opcode == "ADD": folded = left_value + right_value
                    elif opcode == "SUB": folded = left_value - right_value
                    elif opcode == "MUL": folded = left_value * right_value
                    elif opcode == "DIV" and right_value != 0: folded = left_value / right_value
                if folded is not None:
                    constants[result] = folded
                    aliases.pop(result, None)
                    optimized.append(IRInstruction("LOAD_CONST", (folded,), result, ins.line))
                    continue
                identity = None
                if opcode == "ADD" and right_value == 0: identity = left
                elif opcode == "SUB" and right_value == 0: identity = left
                elif opcode == "MUL" and right_value == 1: identity = left
                elif opcode == "DIV" and right_value == 1: identity = left
                if identity is not None:
                    aliases[result] = identity
                    if identity in constants: constants[result] = constants[identity]
                    optimized.append(IRInstruction("MOVE", (identity,), result, ins.line))
                    continue
                if opcode == "MUL" and (left_value == 0 or right_value == 0):
                    constants[result] = Decimal("0")
                    optimized.append(IRInstruction("LOAD_CONST", (Decimal("0"),), result, ins.line))
                    continue
                aliases.pop(result, None)
                constants.pop(result, None)
                optimized.append(IRInstruction(opcode, args, result, ins.line))
                continue

            if result:
                aliases.pop(result, None)
                constants.pop(result, None)
            optimized.append(IRInstruction(opcode, args, result, ins.line))

        return optimized


def optimize(instructions):
    return Optimizer(instructions).optimize()
