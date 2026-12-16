export default function status(req,res){
res.status(200).json({gpt:!!process.env.OPENAI_API_KEY,claude:!!process.env.ANTHROPIC_API_KEY});
}
