import { IsEmail, IsOptional, IsString } from "class-validator";


export class UpdateUserProfile {
    @IsString()
    @IsOptional()
    name?: string;

    @IsOptional()
    @IsEmail()
    email?: string;
}